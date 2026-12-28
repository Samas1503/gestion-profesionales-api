import {
  ComprobanteInternoDto,
  ConvocatoriaDto,
  DisertanteAsignadoDto,
  DisertanteDto,
  InscripcionDto,
  ResumenInscripcionesDto,
} from '../dto/convocatorias.dto';
import {
  ComprobanteInternoEntidad,
  ConvocatoriaEntidad,
  DisertanteAsignadoEntidad,
  DisertanteEntidad,
  InscripcionEntidad,
  ResumenInscripcionesEntidad,
} from '../entities/convocatorias.entity';

export function mapearDisertante(d: DisertanteEntidad): DisertanteDto {
  return {
    id: d.id,
    profesionalId: d.profesionalId,
    nombreCompleto: d.nombreCompleto,
    tituloProfesional: d.tituloProfesional,
    presentacion: d.presentacion,
    esExterno: d.esExterno,
    creadoEn: d.creadoEn,
    actualizadoEn: d.actualizadoEn,
  };
}

export function mapearDisertanteAsignado(d: DisertanteAsignadoEntidad): DisertanteAsignadoDto {
  return { ...mapearDisertante(d), orden: d.orden };
}

export function mapearConvocatoria(c: ConvocatoriaEntidad): ConvocatoriaDto {
  return {
    id: c.id,
    contenidoId: c.contenidoId,
    apertura: c.apertura,
    cierre: c.cierre,
    cupo: c.cupo,
    destinatarios: c.destinatarios,
    costo: c.costo,
    creadoEn: c.creadoEn,
    actualizadoEn: c.actualizadoEn,
  };
}

export function mapearComprobante(c: ComprobanteInternoEntidad): ComprobanteInternoDto {
  return {
    id: c.id,
    inscripcionId: c.inscripcionId,
    movimientoId: c.movimientoId,
    numero: c.numero,
    emitidoEn: c.emitidoEn,
    nombreInscripto: c.nombreInscripto,
    cursoTitulo: c.cursoTitulo,
    monto: c.monto,
    medioPago: c.medioPago,
    tipo: 'interno_no_fiscal',
  };
}

export function mapearInscripcion(i: InscripcionEntidad): InscripcionDto {
  return {
    id: i.id,
    convocatoriaId: i.convocatoriaId,
    contenidoId: i.contenidoId,
    cursoTitulo: i.cursoTitulo,
    tipoInscripto: i.tipoInscripto,
    profesionalId: i.profesionalId,
    nombreCompleto: i.nombreCompleto,
    email: i.email,
    telefono: i.telefono,
    estado: i.estado,
    estadoCobro:
      i.movimientoId !== null ? 'registrado' : i.costo === null ? 'no_requerido' : 'pendiente',
    movimientoId: i.movimientoId,
    registradaEn: i.registradaEn,
    canceladaEn: i.canceladaEn,
    motivoCancelacion: i.motivoCancelacion,
    costo: i.costo,
    comprobante: i.comprobante ? mapearComprobante(i.comprobante) : null,
  };
}

export function mapearResumenInscripciones(
  r: ResumenInscripcionesEntidad,
): ResumenInscripcionesDto {
  return { ...r };
}
