import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Configuracion } from '../../../config/configuracion';
import { Trx } from '../../../database/db-driver';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ProfesionalAltaDto, ProfesionalCambiosDto } from '../dto/profesional-entrada.dto';
import { DatosPersonalesPropiosCambiosDto } from '../dto/datos-personales.dto';
import {
  LegajoPropioDto,
  PaginaProfesionalesDto,
  ProfesionalDetalleDto,
} from '../dto/profesional-respuesta.dto';
import {
  DatosPersonalesEntity,
  DatosPlanos,
  ProfesionalEntity,
  ProfesionalExportacionEntity,
} from '../entities/profesional.entity';
import {
  mapearLegajoPropio,
  mapearProfesionalDetalle,
  mapearProfesionalResumen,
  puedeVerDatosPersonalesInternos,
} from '../mappers/profesional.mapper';
import { ProfesionalesRepository } from '../repositories/profesionales.repository';
import { asegurarPrecargaCuentaEnTrx } from './precarga-cuenta';
import { calcularTiposFaltantes } from '../../documentos/services/regla-faltantes';

const EXPORTACION_LIMITE = 10000;

const ENCABEZADOS_BASE_CSV = [
  'Matrícula',
  'Nombre completo',
  'Apellido',
  'Nombre',
  'Estado de habilitación',
  'Fecha de alta de matrícula',
  'Documentación completa',
  'Obligatorios sin aprobar',
  'Credencial vigente',
];

const ENCABEZADOS_PERSONALES_CSV = ['DNI', 'Fecha de nacimiento', 'Teléfono', 'Email', 'Domicilio'];

function escaparCsv(valor: unknown): string {
  let texto = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  if (/[;"\r\n]/.test(texto)) texto = `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

function fechaCsv(iso: string | null): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function estadoCsv(estado: ProfesionalExportacionEntity['estadoHabilitacion']): string {
  return estado === 'no_habilitado' ? 'no habilitado' : estado;
}

function fechaCompactaEnZona(zona: string, instante: Date): string {
  try {
    const partes = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: zona,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .formatToParts(instante)
        .filter((p) => p.type !== 'literal')
        .map((p) => [p.type, p.value]),
    );
    return `${partes.year}${partes.month}${partes.day}`;
  } catch {
    return instante.toISOString().slice(0, 10).replaceAll('-', '');
  }
}

function csvDeExportacion(
  filas: ProfesionalExportacionEntity[],
  conDatosPersonales: boolean,
): string {
  const encabezados = [
    ...ENCABEZADOS_BASE_CSV,
    ...(conDatosPersonales ? ENCABEZADOS_PERSONALES_CSV : []),
  ];
  const lineas = [encabezados.map(escaparCsv).join(';')];
  for (const f of filas) {
    const base = [
      f.matricula,
      f.nombreCompleto,
      f.apellido ?? '',
      f.nombre ?? '',
      estadoCsv(f.estadoHabilitacion),
      fechaCsv(f.fechaAltaMatricula),
      f.obligatoriosSinAprobar === 0 ? 'si' : 'no',
      String(f.obligatoriosSinAprobar),
      f.credencialVigente ? 'si' : 'no',
    ];
    if (conDatosPersonales) {
      base.push(
        f.datosPersonales?.dni ?? '',
        fechaCsv(f.datosPersonales?.fechaNacimiento ?? null),
        f.datosPersonales?.telefono ?? '',
        f.datosPersonales?.email ?? '',
        f.datosPersonales?.domicilio ?? '',
      );
    }
    lineas.push(base.map(escaparCsv).join(';'));
  }
  return `\ufeff${lineas.join('\r\n')}\r\n`;
}

const MAX_CLAVES_DATOS = 50;
const MAX_BYTES_DATOS = 16 * 1024;

/** RN-1.11: objeto plano, valores escalares, máximo 50 claves y 16 kB. */
export function validarDatosPlanos(valor: Record<string, unknown> | undefined): DatosPlanos {
  if (valor === undefined) return {};
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'datos debe ser un objeto plano');
  }
  const claves = Object.keys(valor);
  if (claves.length > MAX_CLAVES_DATOS) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'datos supera el máximo de claves');
  }
  const salida: DatosPlanos = {};
  for (const clave of claves) {
    if (clave.startsWith('_')) {
      throw new ErrorDeDominio(
        'SOLICITUD_INVALIDA',
        'Las claves de datos con prefijo _ son reservadas',
      );
    }
    const item = valor[clave];
    const tipo = typeof item;
    if (
      item !== null &&
      tipo !== 'string' &&
      tipo !== 'boolean' &&
      (tipo !== 'number' || !Number.isFinite(item))
    ) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'datos solo admite valores escalares');
    }
    salida[clave] = item as string | number | boolean | null;
  }
  if (Buffer.byteLength(JSON.stringify(salida), 'utf8') > MAX_BYTES_DATOS) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'datos supera el tamaño máximo');
  }
  return salida;
}

/** D16: nombreCompleto canónico; en el alta puede armarse con nombre y apellido. */
export function armarNombreCompleto(e: {
  nombreCompleto?: string;
  nombre?: string | null;
  apellido?: string | null;
}): string {
  if (e.nombreCompleto) return e.nombreCompleto;
  if (e.nombre && e.apellido) return `${e.nombre} ${e.apellido}`;
  throw new ErrorDeDominio(
    'SOLICITUD_INVALIDA',
    'nombreCompleto es requerido, o nombre y apellido juntos',
  );
}

function validarContenedorDatosPersonales(valor: unknown): void {
  if (valor === undefined) return;
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'datosPersonales debe ser un objeto');
  }
}

function rechazarNulosNoPermitidos(entrada: Record<string, unknown>): void {
  for (const campo of [
    'nombreCompleto',
    'matricula',
    'estadoHabilitacion',
    'datos',
    'datosPersonales',
  ]) {
    if (entrada[campo] === null) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', `${campo} no admite null`);
    }
  }
}

function camposPresentes(valor: object): string[] {
  return Object.entries(valor)
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k);
}

const CAMPOS_PROPIOS_PERMITIDOS = new Set(['fechaNacimiento', 'email', 'telefono', 'domicilio']);

function seleccionarCamposPropios(
  entrada: DatosPersonalesPropiosCambiosDto,
): DatosPersonalesPropiosCambiosDto {
  const salida: DatosPersonalesPropiosCambiosDto = {};
  if (entrada.fechaNacimiento !== undefined) salida.fechaNacimiento = entrada.fechaNacimiento;
  if (entrada.email !== undefined) salida.email = entrada.email;
  if (entrada.telefono !== undefined) salida.telefono = entrada.telefono;
  if (entrada.domicilio !== undefined) salida.domicilio = entrada.domicilio;
  return salida;
}

function clavesNoPermitidas(entrada: DatosPersonalesPropiosCambiosDto): string[] {
  return Object.keys(entrada).filter((clave) => !CAMPOS_PROPIOS_PERMITIDOS.has(clave));
}

function snapshotProfesional(p: ProfesionalEntity): Record<string, unknown> {
  return {
    nombreCompleto: p.nombreCompleto,
    matricula: p.matricula,
    estadoHabilitacion: p.estadoHabilitacion,
    nombre: p.nombre,
    apellido: p.apellido,
    fechaAltaMatricula: p.fechaAltaMatricula,
    fotoUrl: p.fotoUrl,
    lugarAtencion: p.lugarAtencion,
    localidad: p.localidad,
    datos: p.datos,
    userId: p.userId,
  };
}

@Injectable()
export class ProfesionalesService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ProfesionalesRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
    private readonly config: ConfigService,
  ) {}

  /** Las rutas internas de lectura son solo para alcance `si`; `propio` usa /yo. */
  private exigirAlcanceInterno(sesion: Sesion): void {
    const permiso = sesion.permisos?.find((p) => p.codigo === 'profesional.leer');
    if (permiso?.alcance !== 'si') throw new ErrorDeDominio('SIN_PERMISO');
  }

  private validarFotoUrl(fotoUrl: string | null | undefined): void {
    if (fotoUrl === undefined || fotoUrl === null) return;
    let url: URL;
    try {
      url = new URL(fotoUrl);
    } catch {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'fotoUrl debe ser una URL válida');
    }
    if (url.protocol === 'https:') return;
    const nodeEnv = this.config.get<Configuracion>('configuracion')?.nodeEnv;
    if (url.protocol === 'http:' && url.hostname === 'localhost' && nodeEnv !== 'production')
      return;
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'fotoUrl debe ser https');
  }

  async listar(e: {
    q?: string;
    estadoHabilitacion?: ProfesionalEntity['estadoHabilitacion'];
    limite: number;
    cursor?: string;
  }): Promise<PaginaProfesionalesDto> {
    const sesion = contextoRequest.requerirSesion();
    this.exigirAlcanceInterno(sesion);
    if (e.cursor !== undefined && e.cursor.length === 0)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Cursor inválido');
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, {
        tenantId: sesion.tenant.id,
        q: e.q,
        estadoHabilitacion: e.estadoHabilitacion,
        cursor: decodificado,
        limite: e.limite,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos: datos.map(mapearProfesionalResumen),
        siguienteCursor:
          hayMas && ultimo ? this.cursor.codificar(ultimo.nombreCompleto, ultimo.id) : null,
      };
    });
  }

  async exportarCsv(e: {
    estadoHabilitacion?: ProfesionalEntity['estadoHabilitacion'];
  }): Promise<{ contenido: string; nombreArchivo: string }> {
    const sesion = contextoRequest.requerirSesion();
    return this.runner.runEnTenant(async (trx) => {
      const filas = await this.repo.listarParaExportacion(
        trx,
        sesion.tenant.id,
        e.estadoHabilitacion,
        EXPORTACION_LIMITE + 1,
      );
      if (filas.length > EXPORTACION_LIMITE) throw new ErrorDeDominio('EXPORTACION_EXCEDIDA');
      const conDatosPersonales =
        sesion.permisos?.some((p) => p.codigo === 'datos_personales.leer' && p.alcance === 'si') ??
        false;
      await this.auditoria.registrar(trx, {
        accion: 'profesional.exportar',
        recursoTipo: 'profesional',
        recursoId: null,
        detalle: {
          filas: filas.length,
          filtros: e.estadoHabilitacion ? ['estadoHabilitacion'] : [],
        },
      });
      const zona = await this.repo.zonaHorariaTenant(trx, sesion.tenant.id);
      const fecha = fechaCompactaEnZona(zona, new Date());
      return {
        contenido: csvDeExportacion(filas, conDatosPersonales),
        nombreArchivo: `legajos-${fecha}.csv`,
      };
    });
  }

  /**
   * Composición interna en la transacción del llamador: la aprobación de una
   * solicitud de matriculación crea el legajo y su precarga de cuenta de forma
   * atómica con la resolución. No abre otra transacción ni valida permisos del
   * caso de uso externo, que ya fueron verificados por el módulo llamador.
   */
  async crearLegajoPorAprobacionEnTrx(
    trx: Trx,
    tenantId: string,
    e: { nombreCompleto: string; matricula: string; email: string; telefono: string },
  ): Promise<string> {
    const profesional = await this.repo.insertar(trx, tenantId, {
      nombreCompleto: e.nombreCompleto,
      matricula: e.matricula,
      estadoHabilitacion: 'pendiente',
      datos: {},
      nombre: null,
      apellido: null,
      fechaAltaMatricula: null,
      fotoUrl: null,
      lugarAtencion: null,
      localidad: null,
    });
    await this.repo.upsertDatosPersonales(trx, tenantId, profesional.id, {
      email: e.email,
      telefono: e.telefono,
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
      repo: this.repo,
      auditoria: this.auditoria,
      tenantId,
      profesionalId: profesional.id,
    });
    return profesional.id;
  }

  async crear(entrada: ProfesionalAltaDto): Promise<ProfesionalDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    rechazarNulosNoPermitidos(entrada as unknown as Record<string, unknown>);
    validarContenedorDatosPersonales(entrada.datosPersonales);
    const nombreCompleto = armarNombreCompleto(entrada);
    this.validarFotoUrl(entrada.fotoUrl);
    const datos = validarDatosPlanos(entrada.datos);
    return this.runner.runEnTenant(async (trx) => {
      const creado = await this.repo.insertar(trx, sesion.tenant.id, {
        nombreCompleto,
        matricula: entrada.matricula,
        estadoHabilitacion: entrada.estadoHabilitacion ?? 'pendiente',
        datos,
        nombre: entrada.nombre ?? null,
        apellido: entrada.apellido ?? null,
        fechaAltaMatricula: entrada.fechaAltaMatricula ?? null,
        fotoUrl: entrada.fotoUrl ?? null,
        lugarAtencion: entrada.lugarAtencion ?? null,
        localidad: entrada.localidad ?? null,
      });
      if (entrada.datosPersonales !== undefined) {
        await this.repo.upsertDatosPersonales(
          trx,
          sesion.tenant.id,
          creado.id,
          entrada.datosPersonales,
        );
        await this.auditoria.registrar(trx, {
          accion: 'datos_personales.editar',
          recursoTipo: 'datos_personales',
          recursoId: creado.id,
          detalle: { campos: camposPresentes(entrada.datosPersonales) },
        });
      }
      await asegurarPrecargaCuentaEnTrx({
        trx,
        repo: this.repo,
        auditoria: this.auditoria,
        tenantId: sesion.tenant.id,
        profesionalId: creado.id,
      });
      await this.auditoria.registrar(trx, {
        accion: 'profesional.crear',
        recursoTipo: 'profesional',
        recursoId: creado.id,
        antes: null,
        despues: snapshotProfesional(creado),
      });
      return this.armarDetalle(trx, creado, puedeVerDatosPersonalesInternos(sesion.roles));
    });
  }

  async obtener(profesionalId: string): Promise<ProfesionalDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    this.exigirAlcanceInterno(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const profesional = await this.repo.obtenerPorId(trx, sesion.tenant.id, profesionalId);
      if (!profesional) throw new ErrorDeDominio('NO_ENCONTRADO');
      return this.armarDetalle(trx, profesional, puedeVerDatosPersonalesInternos(sesion.roles));
    });
  }

  private async armarLegajoPropio(
    trx: Trx,
    tenantId: string,
    profesional: ProfesionalEntity,
  ): Promise<LegajoPropioDto> {
    const profesionalId = profesional.id;
    const tipos = await this.repo.listarTiposObligatorios(trx, tenantId);
    const documentos = await this.repo.documentosDeProfesional(trx, tenantId, profesionalId);
    const formacion = await this.repo.formacionesDeProfesional(trx, tenantId, profesionalId);
    const datosPersonales = await this.repo.obtenerDatosPersonales(trx, tenantId, profesionalId);
    await this.auditoria.registrar(trx, {
      accion: 'datos_personales.leer',
      recursoTipo: 'datos_personales',
      recursoId: profesionalId,
      detalle: {},
    });
    return mapearLegajoPropio({
      profesional,
      documentacionFaltante: calcularTiposFaltantes(tipos, documentos),
      formacion,
      datosPersonales,
    });
  }

  async obtenerPropio(): Promise<LegajoPropioDto> {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.roles.includes('profesional')) throw new ErrorDeDominio('SIN_PERMISO');
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    const profesionalId = sesion.profesionalId;
    return this.runner.runEnTenant(async (trx) => {
      const profesional = await this.repo.obtenerPorId(trx, sesion.tenant.id, profesionalId);
      if (!profesional) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
      return this.armarLegajoPropio(trx, sesion.tenant.id, profesional);
    });
  }

  async actualizarPropio(entrada: DatosPersonalesPropiosCambiosDto): Promise<LegajoPropioDto> {
    const sesion = contextoRequest.requerirSesion();
    if (!sesion.roles.includes('profesional')) throw new ErrorDeDominio('SIN_PERMISO');
    if (!sesion.profesionalId) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    const valorEntrada: unknown = entrada;
    if (!valorEntrada || typeof valorEntrada !== 'object' || Array.isArray(valorEntrada)) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar un objeto de cambios');
    }
    if (clavesNoPermitidas(entrada).length) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Contiene campos no editables');
    }
    const cambiosPermitidos = seleccionarCamposPropios(entrada);
    const campos = camposPresentes(cambiosPermitidos);
    if (!campos.length) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un campo');
    }
    const profesionalId = sesion.profesionalId;
    return this.runner.runEnTenant(async (trx) => {
      const profesional = await this.repo.obtenerPorId(trx, sesion.tenant.id, profesionalId);
      if (!profesional) throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
      await this.repo.upsertDatosPersonales(
        trx,
        sesion.tenant.id,
        profesionalId,
        cambiosPermitidos,
      );
      await this.auditoria.registrar(trx, {
        accion: 'datos_personales.actualizar_propio',
        recursoTipo: 'datos_personales',
        recursoId: profesionalId,
        detalle: { campos },
      });
      return this.armarLegajoPropio(trx, sesion.tenant.id, profesional);
    });
  }

  async actualizar(
    profesionalId: string,
    entrada: ProfesionalCambiosDto,
  ): Promise<ProfesionalDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    rechazarNulosNoPermitidos(entrada as unknown as Record<string, unknown>);
    validarContenedorDatosPersonales(entrada.datosPersonales);
    const campos = camposPresentes(entrada);
    if (!campos.length) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Debe enviar al menos un campo');
    }
    this.validarFotoUrl(entrada.fotoUrl);
    const datos = entrada.datos === undefined ? undefined : validarDatosPlanos(entrada.datos);
    return this.runner.runEnTenant(async (trx) => {
      const antes = await this.repo.obtenerPorId(trx, sesion.tenant.id, profesionalId);
      if (!antes) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.repo.actualizar(trx, sesion.tenant.id, profesionalId, {
        ...(entrada.nombreCompleto !== undefined ? { nombreCompleto: entrada.nombreCompleto } : {}),
        ...(entrada.matricula !== undefined ? { matricula: entrada.matricula } : {}),
        ...(entrada.estadoHabilitacion !== undefined
          ? { estadoHabilitacion: entrada.estadoHabilitacion }
          : {}),
        ...(datos !== undefined ? { datos } : {}),
        ...(entrada.nombre !== undefined ? { nombre: entrada.nombre } : {}),
        ...(entrada.apellido !== undefined ? { apellido: entrada.apellido } : {}),
        ...(entrada.fechaAltaMatricula !== undefined
          ? { fechaAltaMatricula: entrada.fechaAltaMatricula }
          : {}),
        ...(entrada.fotoUrl !== undefined ? { fotoUrl: entrada.fotoUrl } : {}),
        ...(entrada.lugarAtencion !== undefined ? { lugarAtencion: entrada.lugarAtencion } : {}),
        ...(entrada.localidad !== undefined ? { localidad: entrada.localidad } : {}),
      });
      if (entrada.datosPersonales !== undefined) {
        await this.repo.upsertDatosPersonales(
          trx,
          sesion.tenant.id,
          profesionalId,
          entrada.datosPersonales,
        );
        await this.auditoria.registrar(trx, {
          accion: 'datos_personales.editar',
          recursoTipo: 'datos_personales',
          recursoId: profesionalId,
          detalle: { campos: camposPresentes(entrada.datosPersonales) },
        });
      }
      const despues = await this.repo.obtenerPorId(trx, sesion.tenant.id, profesionalId);
      if (!despues) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'profesional.actualizar',
        recursoTipo: 'profesional',
        recursoId: profesionalId,
        detalle: { campos: campos.filter((c) => c !== 'datosPersonales') },
        antes: snapshotProfesional(antes),
        despues: snapshotProfesional(despues),
      });
      if (
        entrada.estadoHabilitacion !== undefined &&
        antes.estadoHabilitacion !== despues.estadoHabilitacion
      ) {
        await this.auditoria.registrar(trx, {
          accion: 'profesional.cambiar_habilitacion',
          recursoTipo: 'profesional',
          recursoId: profesionalId,
          detalle: { campos: ['estadoHabilitacion'] },
          antes: { estadoHabilitacion: antes.estadoHabilitacion },
          despues: { estadoHabilitacion: despues.estadoHabilitacion },
        });
      }
      if (
        entrada.estadoHabilitacion !== undefined ||
        entrada.datosPersonales?.email !== undefined
      ) {
        await asegurarPrecargaCuentaEnTrx({
          trx,
          repo: this.repo,
          auditoria: this.auditoria,
          tenantId: sesion.tenant.id,
          profesionalId,
        });
      }
      return this.armarDetalle(trx, despues, puedeVerDatosPersonalesInternos(sesion.roles));
    });
  }

  /** Arma la vista completa y audita la lectura de datos personales cuando la clave se incluye. */
  private async armarDetalle(
    trx: Trx,
    profesional: ProfesionalEntity,
    incluirDatosPersonales: boolean,
  ): Promise<ProfesionalDetalleDto> {
    const sesion = contextoRequest.requerirSesion();
    const tipos = await this.repo.listarTiposObligatorios(trx, sesion.tenant.id);
    const documentos = await this.repo.documentosDeProfesional(
      trx,
      sesion.tenant.id,
      profesional.id,
    );
    const presentados = await this.repo.contarPresentados(trx, sesion.tenant.id, profesional.id);
    const formacion = await this.repo.formacionesDeProfesional(
      trx,
      sesion.tenant.id,
      profesional.id,
    );
    const credencial = await this.repo.credencialVigente(trx, sesion.tenant.id, profesional.id);
    let datosPersonales: DatosPersonalesEntity | null | undefined;
    if (incluirDatosPersonales) {
      datosPersonales = await this.repo.obtenerDatosPersonales(
        trx,
        sesion.tenant.id,
        profesional.id,
      );
      await this.auditoria.registrar(trx, {
        accion: 'datos_personales.leer',
        recursoTipo: 'datos_personales',
        recursoId: profesional.id,
        detalle: {},
      });
    }
    return mapearProfesionalDetalle({
      profesional,
      presentados,
      faltantes: calcularTiposFaltantes(tipos, documentos).length,
      credencial,
      formacion,
      ...(incluirDatosPersonales ? { datosPersonales } : {}),
    });
  }
}
