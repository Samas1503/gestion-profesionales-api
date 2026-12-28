import { PadronItemDto } from '../dto/padron.dto';
import {
  FormacionPublicaDto,
  PerfilPublicoDto,
  PerfilPublicoResumenDto,
} from '../dto/perfil-publico.dto';
import {
  FormacionPublicaEntidad,
  PadronItemEntidad,
  PerfilPublicoResumenEntidad,
} from '../entities/portal-publico.entity';

/**
 * Mappers de lista blanca explícita (D20): cada campo se copia a mano para que
 * ninguna columna interna (dni, contacto, domicilio, datos, userId…) pueda
 * colarse a la respuesta pública aunque la entidad crezca.
 */
export function mapearPadronItem(f: PadronItemEntidad): PadronItemDto {
  return {
    nombreCompleto: f.nombreCompleto,
    matricula: f.matricula,
    localidad: f.localidad,
  };
}

export function mapearPerfilPublicoResumen(
  f: PerfilPublicoResumenEntidad,
): PerfilPublicoResumenDto {
  return {
    id: f.id,
    nombreCompleto: f.nombreCompleto,
    matricula: f.matricula,
    estadoHabilitacion: f.estadoHabilitacion,
    fotoUrl: f.fotoUrl,
    localidad: f.localidad,
  };
}

export function mapearFormacionPublica(f: FormacionPublicaEntidad): FormacionPublicaDto {
  return {
    tipo: f.tipo,
    titulo: f.titulo,
    institucion: f.institucion,
    fecha: f.fecha,
    anio: f.anio,
    horas: f.horas,
    detalle: f.detalle,
    tieneRespaldo: f.tieneRespaldo,
  };
}

export function mapearPerfilPublico(
  resumen: PerfilPublicoResumenEntidad,
  formacion: FormacionPublicaEntidad[],
): PerfilPublicoDto {
  return {
    ...mapearPerfilPublicoResumen(resumen),
    formacion: formacion.map(mapearFormacionPublica),
  };
}
