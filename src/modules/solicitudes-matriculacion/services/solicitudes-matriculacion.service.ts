import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ProfesionalesRepository } from '../../profesionales/repositories/profesionales.repository';
import { asegurarPrecargaCuentaEnTrx } from '../../profesionales/services/precarga-cuenta';
import {
  EstadoSolicitudMatriculacion,
  SolicitudMatriculacionEntity,
} from '../entities/solicitud-matriculacion.entity';
import { SolicitudesMatriculacionRepository } from '../repositories/solicitudes-matriculacion.repository';

function validarCombinacion(e: {
  resolucion: 'aprobada' | 'observada' | 'rechazada';
  motivo?: string;
  matricula?: string;
}): void {
  if (e.resolucion === 'aprobada' && !e.matricula) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'matricula es requerida para aprobar');
  }
  if (e.resolucion !== 'aprobada' && e.matricula) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'matricula solo aplica a una aprobación');
  }
  if (e.resolucion !== 'aprobada' && !e.motivo) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es requerido para observar o rechazar');
  }
}

@Injectable()
export class SolicitudesMatriculacionService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: SolicitudesMatriculacionRepository,
    private readonly profesionales: ProfesionalesRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  private async tenantIdPublico(trx: Trx, slug: string): Promise<string> {
    const filas = await trx.query<{ tenant_id_por_slug: string | null }>(
      'select app.tenant_id_por_slug($1)',
      [slug],
    );
    const tenantId = filas[0]?.tenant_id_por_slug ?? null;
    if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO');
    return tenantId;
  }

  async registrarPublica(e: {
    tenantSlug: string;
    nombreCompleto: string;
    email: string;
    telefono: string;
    documentos: { tipo: string; detalle?: string }[];
  }): Promise<void> {
    const tenantId = await this.runner.runSinTenant((trx) =>
      this.tenantIdPublico(trx, e.tenantSlug),
    );
    await this.runner.runEnTenantId(tenantId, async (trx) => {
      await this.repo.registrarPublica(trx, tenantId, {
        nombreCompleto: e.nombreCompleto,
        email: e.email,
        telefono: e.telefono,
        documentos: e.documentos,
      });
      await this.auditoria.registrar(trx, {
        accion: 'solicitud_matriculacion.registrar',
        recursoTipo: 'solicitud_matriculacion',
        recursoId: null,
        detalle: {},
      });
    });
  }

  async listar(e: {
    estado?: EstadoSolicitudMatriculacion;
    limite: number;
    cursor?: string;
  }): Promise<Pagina<SolicitudMatriculacionEntity>> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, sesion.tenant.id, {
        estado: e.estado,
        cursor: decodificado,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      await this.auditoria.registrar(trx, {
        accion: 'solicitud_matriculacion.leer',
        recursoTipo: 'solicitud_matriculacion',
        recursoId: null,
        detalle: {
          cantidad: datos.length,
          filtros: e.estado ? ['estado'] : [],
        },
      });
      return {
        datos,
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.creadoEn, ultimo.id) : null,
      };
    });
  }

  async obtener(id: string): Promise<SolicitudMatriculacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const solicitud = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
      if (!solicitud) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'solicitud_matriculacion.leer',
        recursoTipo: 'solicitud_matriculacion',
        recursoId: id,
        detalle: {},
      });
      return solicitud;
    });
  }

  async resolver(
    id: string,
    entrada: {
      resolucion: 'aprobada' | 'observada' | 'rechazada';
      motivo?: string;
      matricula?: string;
    },
  ): Promise<SolicitudMatriculacionEntity> {
    validarCombinacion(entrada);
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.buscarParaActualizar(trx, sesion.tenant.id, id);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estado === 'aprobada' || antes.estado === 'rechazada') {
        throw new ErrorDeDominio('SOLICITUD_YA_RESUELTA');
      }
      if (antes.estado === 'observada' && entrada.resolucion === 'observada') {
        throw new ErrorDeDominio('ESTADO_INVALIDO');
      }

      let profesionalId: string | null = null;
      if (entrada.resolucion === 'aprobada') {
        const profesional = await this.profesionales.insertar(trx, sesion.tenant.id, {
          nombreCompleto: antes.nombreCompleto,
          matricula: entrada.matricula!,
          estadoHabilitacion: 'pendiente',
          datos: {},
          nombre: null,
          apellido: null,
          fechaAltaMatricula: null,
          fotoUrl: null,
          especialidades: [],
          lugarAtencion: null,
        });
        profesionalId = profesional.id;
        await this.profesionales.upsertDatosPersonales(trx, sesion.tenant.id, profesional.id, {
          email: antes.email,
          telefono: antes.telefono,
        });
        await this.auditoria.registrar(trx, {
          accion: 'profesional.crear',
          recursoTipo: 'profesional',
          recursoId: profesional.id,
          despues: {
            matricula: profesional.matricula,
            estadoHabilitacion: profesional.estadoHabilitacion,
          },
        });
        await this.auditoria.registrar(trx, {
          accion: 'datos_personales.editar',
          recursoTipo: 'datos_personales',
          recursoId: profesional.id,
          detalle: { campos: ['email', 'telefono'] },
        });
        await asegurarPrecargaCuentaEnTrx({
          trx,
          repo: this.profesionales,
          auditoria: this.auditoria,
          tenantId: sesion.tenant.id,
          profesionalId: profesional.id,
        });
      }

      await this.repo.marcarResolucion(trx, sesion.tenant.id, id, {
        estado: entrada.resolucion,
        motivo: entrada.motivo ?? null,
        profesionalId,
        resueltaPor: sesion.userId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'solicitud_matriculacion.resolver',
        recursoTipo: 'solicitud_matriculacion',
        recursoId: id,
        detalle: { resolucion: entrada.resolucion },
      });
      const despues = await this.repo.buscarPorId(trx, sesion.tenant.id, id);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      return despues;
    });
  }
}
