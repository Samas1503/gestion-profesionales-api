import { Injectable } from '@nestjs/common';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { FormacionAltaDto, FormacionCambiosDto } from '../dto/formacion.dto';
import { FormacionEntity, TipoFormacion } from '../entities/formacion.entity';
import { FormacionRepository } from '../repositories/formacion.repository';

function validarAnio(anio: number | null | undefined): void {
  if (anio === null || anio === undefined) return;
  const maximo = new Date().getFullYear() + 1;
  if (anio < 1950 || anio > maximo) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', `anio debe estar entre 1950 y ${maximo}`);
  }
}

function validarHoras(tipo: TipoFormacion, horas: number | null | undefined): void {
  if (horas !== null && horas !== undefined && tipo !== 'curso') {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'horas solo puede informarse en un curso');
  }
}

/** Se pasan todos los campos: calcularDiff deja valores solo en la lista blanca y enmascara el resto. */
function paraAuditoria(f: FormacionEntity): Record<string, unknown> {
  return {
    tipo: f.tipo,
    titulo: f.titulo,
    institucion: f.institucion,
    fecha: f.fecha,
    anio: f.anio,
    horas: f.horas,
    detalle: f.detalle,
    documentoId: f.documentoId,
    tieneRespaldo: f.tieneRespaldo,
    estadoValidacion: f.estadoValidacion,
    validadaEn: f.validadaEn,
  };
}

@Injectable()
export class FormacionService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: FormacionRepository,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async exigirProfesional(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
  ): Promise<void> {
    if (!(await this.repo.profesionalExiste(trx, tenantId, profesionalId))) {
      throw new ErrorDeDominio('NO_ENCONTRADO');
    }
  }

  /** RN de la adenda: validación de la referencia antes de escribir, no solo por FK. */
  private async exigirDocumentoValido(
    trx: Trx,
    tenantId: string,
    profesionalId: string,
    documentoId: string | null | undefined,
  ): Promise<void> {
    if (!documentoId) return;
    const documento = await this.repo.buscarDocumentoDelProfesional(
      trx,
      tenantId,
      profesionalId,
      documentoId,
    );
    if (!documento) throw new ErrorDeDominio('REFERENCIA_INVALIDA');
  }

  async crear(profesionalId: string, e: FormacionAltaDto): Promise<FormacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    validarAnio(e.anio);
    validarHoras(e.tipo, e.horas);
    return this.runner.runEnTenant(async (trx) => {
      const tenantId = sesion.tenant.id;
      await this.exigirProfesional(trx, tenantId, profesionalId);
      await this.exigirDocumentoValido(trx, tenantId, profesionalId, e.documentoId);
      const creada = await this.repo.insertar(trx, tenantId, profesionalId, {
        tipo: e.tipo,
        titulo: e.titulo,
        institucion: e.institucion,
        fecha: e.fecha ?? null,
        anio: e.anio ?? null,
        horas: e.horas ?? null,
        detalle: e.detalle ?? null,
        documentoId: e.documentoId ?? null,
      });
      await this.auditoria.registrar(trx, {
        accion: 'formacion.crear',
        recursoTipo: 'formacion',
        recursoId: creada.id,
        despues: paraAuditoria(creada),
      });
      return creada;
    });
  }

  async actualizar(
    profesionalId: string,
    formacionId: string,
    cambios: FormacionCambiosDto,
  ): Promise<FormacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    if (Object.values(cambios).every((valor) => valor === undefined)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un cambio');
    }
    return this.runner.runEnTenant(async (trx) => {
      const tenantId = sesion.tenant.id;
      await this.exigirProfesional(trx, tenantId, profesionalId);
      const antes = await this.repo.buscarPorId(trx, tenantId, profesionalId, formacionId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');

      const tipoFinal = cambios.tipo ?? antes.tipo;
      const horasFinal = cambios.horas !== undefined ? cambios.horas : antes.horas;
      const anioFinal = cambios.anio !== undefined ? cambios.anio : antes.anio;
      validarHoras(tipoFinal, horasFinal);
      validarAnio(anioFinal);
      if (cambios.documentoId !== undefined && cambios.documentoId !== null) {
        await this.exigirDocumentoValido(trx, tenantId, profesionalId, cambios.documentoId);
      }

      const despues = await this.repo.actualizar(
        trx,
        tenantId,
        profesionalId,
        formacionId,
        cambios,
      );
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'formacion.actualizar',
        recursoTipo: 'formacion',
        recursoId: formacionId,
        antes: paraAuditoria(antes),
        despues: paraAuditoria(despues),
      });
      return despues;
    });
  }

  async validar(profesionalId: string, formacionId: string): Promise<FormacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const tenantId = sesion.tenant.id;
      await this.exigirProfesional(trx, tenantId, profesionalId);
      const antes = await this.repo.buscarPorId(trx, tenantId, profesionalId, formacionId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      if (antes.estadoValidacion === 'validada') {
        await this.auditoria.registrar(trx, {
          accion: 'formacion.validar',
          recursoTipo: 'formacion',
          recursoId: formacionId,
          antes: paraAuditoria(antes),
          despues: paraAuditoria(antes),
        });
        return antes;
      }
      if (!antes.documentoId) throw new ErrorDeDominio('RESPALDO_NO_APROBADO');
      const documento = await this.repo.buscarDocumentoDelProfesional(
        trx,
        tenantId,
        profesionalId,
        antes.documentoId,
      );
      if (!documento) throw new ErrorDeDominio('REFERENCIA_INVALIDA');
      if (documento.estado !== 'aprobado') throw new ErrorDeDominio('RESPALDO_NO_APROBADO');
      const despues = await this.repo.marcarValidacion(
        trx,
        tenantId,
        profesionalId,
        formacionId,
        true,
      );
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'formacion.validar',
        recursoTipo: 'formacion',
        recursoId: formacionId,
        antes: paraAuditoria(antes),
        despues: paraAuditoria(despues),
      });
      return despues;
    });
  }

  async revocarValidacion(
    profesionalId: string,
    formacionId: string,
    motivo: string,
  ): Promise<FormacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    const limpio = motivo.trim();
    if (limpio.length < 2 || limpio.length > 500) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo debe tener entre 2 y 500 caracteres');
    }
    return this.runner.runEnTenant(async (trx) => {
      const tenantId = sesion.tenant.id;
      await this.exigirProfesional(trx, tenantId, profesionalId);
      const antes = await this.repo.buscarPorId(trx, tenantId, profesionalId, formacionId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      const despues =
        antes.estadoValidacion === 'pendiente'
          ? antes
          : await this.repo.marcarValidacion(trx, tenantId, profesionalId, formacionId, false);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'formacion.revocar_validacion',
        recursoTipo: 'formacion',
        recursoId: formacionId,
        antes: paraAuditoria(antes),
        despues: paraAuditoria(despues),
      });
      return despues;
    });
  }

  async eliminar(profesionalId: string, formacionId: string, motivo?: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(
      async (trx) => {
        const tenantId = sesion.tenant.id;
        await this.exigirProfesional(trx, tenantId, profesionalId);
        const antes = await this.repo.buscarPorId(trx, tenantId, profesionalId, formacionId);
        await this.repo.borrarLogico(
          trx,
          tenantId,
          profesionalId,
          formacionId,
          motivo,
          sesion.userId,
        );
        await this.auditoria.registrar(trx, {
          accion: 'formacion.eliminar',
          recursoTipo: 'formacion',
          recursoId: formacionId,
          antes: antes ? paraAuditoria(antes) : null,
          detalle: motivo ? { motivo } : {},
        });
      },
      { verEliminados: true },
    );
  }

  async restaurar(profesionalId: string, formacionId: string): Promise<FormacionEntity> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(
      async (trx) => {
        const tenantId = sesion.tenant.id;
        await this.exigirProfesional(trx, tenantId, profesionalId);
        await this.repo.restaurar(trx, tenantId, profesionalId, formacionId);
        const restaurada = await this.repo.buscarPorId(trx, tenantId, profesionalId, formacionId);
        if (!restaurada) throw new ErrorDeDominio('NO_ENCONTRADO');
        await this.auditoria.registrar(trx, {
          accion: 'formacion.restaurar',
          recursoTipo: 'formacion',
          recursoId: formacionId,
          despues: paraAuditoria(restaurada),
        });
        return restaurada;
      },
      { verEliminados: true },
    );
  }
}
