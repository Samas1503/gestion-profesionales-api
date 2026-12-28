import {
  CredencialResumenEntity,
  DatosPersonalesEntity,
  FormacionEntity,
  ProfesionalEntity,
  ProfesionalResumenEntity,
  TipoDocumentoFaltanteEntity,
} from '../entities/profesional.entity';
import {
  CredencialResumenDto,
  FormacionDto,
  LegajoPropioDto,
  ProfesionalDetalleDto,
  ProfesionalDto,
} from '../dto/profesional-respuesta.dto';
import { DatosPersonalesDto } from '../dto/datos-personales.dto';

export function fechaDeBase(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
}

export function fechaHoraDeBase(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString();
  const texto = String(valor);
  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? texto : fecha.toISOString();
}

/** D21: mapper explícito. Solo presidencia y secretaría reciben la clave en la vista interna. */
export function puedeVerDatosPersonalesInternos(roles: readonly string[]): boolean {
  return roles.includes('presidencia') || roles.includes('secretaria');
}

export function mapearProfesionalResumen(e: ProfesionalResumenEntity): ProfesionalDto {
  return {
    id: e.id,
    nombreCompleto: e.nombreCompleto,
    matricula: e.matricula,
    estadoHabilitacion: e.estadoHabilitacion,
  };
}

export function mapearFormacion(e: FormacionEntity): FormacionDto {
  return {
    id: e.id,
    tipo: e.tipo,
    titulo: e.titulo,
    institucion: e.institucion,
    fecha: e.fecha,
    anio: e.anio,
    horas: e.horas,
    detalle: e.detalle,
    documentoId: e.documentoId,
    tieneRespaldo: e.tieneRespaldo,
    estadoValidacion: e.estadoValidacion,
    validadaEn: e.validadaEn,
  };
}

export function mapearDatosPersonales(e: DatosPersonalesEntity | null): DatosPersonalesDto {
  return {
    dni: e?.dni ?? null,
    fechaNacimiento: e?.fechaNacimiento ?? null,
    telefono: e?.telefono ?? null,
    email: e?.email ?? null,
    domicilio: e?.domicilio ?? null,
  };
}

function mapearCredencial(e: CredencialResumenEntity | null): CredencialResumenDto | null {
  return e ? { id: e.id, emitidaEn: e.emitidaEn } : null;
}

export function mapearProfesionalDetalle(e: {
  profesional: ProfesionalEntity;
  presentados: number;
  faltantes: number;
  credencial: CredencialResumenEntity | null;
  formacion: FormacionEntity[];
  datosPersonales?: DatosPersonalesEntity | null;
}): ProfesionalDetalleDto {
  const p = e.profesional;
  const detalle: ProfesionalDetalleDto = {
    ...mapearProfesionalResumen(p),
    nombre: p.nombre,
    apellido: p.apellido,
    fechaAltaMatricula: p.fechaAltaMatricula,
    fotoUrl: p.fotoUrl,
    lugarAtencion: p.lugarAtencion,
    localidad: p.localidad,
    datos: p.datos,
    userId: p.userId,
    creadoEn: p.creadoEn,
    actualizadoEn: p.actualizadoEn,
    documentacion: { presentados: e.presentados, faltantes: e.faltantes },
    credencial: mapearCredencial(e.credencial),
    formacion: e.formacion.map(mapearFormacion),
  };
  // La clave existe únicamente cuando el service decidió incluirla por rol (D21).
  if (e.datosPersonales !== undefined)
    detalle.datosPersonales = mapearDatosPersonales(e.datosPersonales);
  return detalle;
}

export function mapearLegajoPropio(e: {
  profesional: ProfesionalEntity;
  documentacionFaltante: TipoDocumentoFaltanteEntity[];
  formacion: FormacionEntity[];
  datosPersonales: DatosPersonalesEntity | null;
}): LegajoPropioDto {
  const p = e.profesional;
  return {
    ...mapearProfesionalResumen(p),
    nombre: p.nombre,
    apellido: p.apellido,
    fechaAltaMatricula: p.fechaAltaMatricula,
    fotoUrl: p.fotoUrl,
    lugarAtencion: p.lugarAtencion,
    localidad: p.localidad,
    documentacionFaltante: e.documentacionFaltante.map((t) => ({
      codigo: t.codigo,
      nombre: t.nombre,
      situacion: t.situacion,
    })),
    formacion: e.formacion.map(mapearFormacion),
    datosPersonales: mapearDatosPersonales(e.datosPersonales),
  };
}
