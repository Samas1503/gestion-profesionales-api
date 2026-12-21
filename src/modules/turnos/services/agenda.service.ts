import { Injectable } from '@nestjs/common';
import { contextoRequest, Sesion } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { TransactionRunner } from '../../../database/transaction-runner';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { BloqueoEntidad, FranjaEntidad } from '../entities/agenda.entity';
import { AgendaRepository } from '../repositories/agenda.repository';
import { ErrorAgenda } from '../errores/error-agenda';

function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function instante(valor: string, campo: string): Date {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime()))
    throw new ErrorDeDominio('SOLICITUD_INVALIDA', `${campo} no es un instante válido`);
  return d;
}

/**
 * Misma regla que la exclusión `horarios_sin_solape`: dos franjas del mismo
 * día se solapan si se solapan sus rangos de horas Y sus vigencias. Una
 * vigencia NULL es abierta de ese lado; los extremos hasta son exclusivos.
 */
function seSolapan(a: FranjaEntidad, b: FranjaEntidad): boolean {
  if (a.diaSemana !== b.diaSemana) return false;
  if (!(a.horaInicioMin < b.horaFinMin && b.horaInicioMin < a.horaFinMin)) return false;
  const aDesde = a.vigenciaDesde ?? '0000-01-01';
  const aHasta = a.vigenciaHasta ?? '9999-12-31';
  const bDesde = b.vigenciaDesde ?? '0000-01-01';
  const bHasta = b.vigenciaHasta ?? '9999-12-31';
  return aDesde < bHasta && bDesde < aHasta;
}

@Injectable()
export class AgendaService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: AgendaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
  ) {}

  /** El actor necesita un legajo profesional vinculado (alcance propio). */
  private profesionalDeSesion(sesion: Sesion): string {
    if (!sesion.roles.includes('profesional') || !sesion.profesionalId)
      throw new ErrorDeDominio('PROFESIONAL_NO_VINCULADO');
    return sesion.profesionalId;
  }

  // ── Horarios (HU-2.10/2.11) ───────────────────────────────────────────

  async horarios(): Promise<FranjaEntidad[]> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant((trx) =>
      this.repo.horarios(trx, sesion.tenant.id, profesionalId),
    );
  }

  /**
   * PUT reemplaza el conjunto completo validando que las franjas no se
   * solapen entre sí. INVARIANTE: no se toca ningún turno (RN-2.9): solo
   * cambia la marca «fuera de horario» al listarlos.
   */
  async reemplazarHorarios(e: {
    franjas: {
      diaSemana: number;
      horaInicio: string;
      horaFin: string;
      duracionTurnoMinutos: number;
      vigenciaDesde?: string;
      vigenciaHasta?: string;
    }[];
  }): Promise<FranjaEntidad[]> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const franjas: FranjaEntidad[] = e.franjas.map((f) => ({
      diaSemana: f.diaSemana,
      horaInicioMin: aMinutos(f.horaInicio),
      horaFinMin: aMinutos(f.horaFin),
      duracionTurnoMinutos: f.duracionTurnoMinutos,
      vigenciaDesde: f.vigenciaDesde ?? null,
      vigenciaHasta: f.vigenciaHasta ?? null,
    }));
    for (const f of franjas) {
      if (f.horaInicioMin >= f.horaFinMin)
        throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'horaInicio debe ser anterior a horaFin');
      if (f.vigenciaDesde && f.vigenciaHasta && f.vigenciaHasta < f.vigenciaDesde)
        throw new ErrorDeDominio(
          'SOLICITUD_INVALIDA',
          'vigenciaHasta no puede ser anterior a vigenciaDesde',
        );
    }
    for (let i = 0; i < franjas.length; i += 1)
      for (let j = i + 1; j < franjas.length; j += 1)
        if (seSolapan(franjas[i], franjas[j]))
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'Las franjas se solapan entre sí');
    return this.runner.runEnTenant(async (trx) => {
      await this.repo.reemplazarHorarios(trx, sesion.tenant.id, profesionalId, franjas);
      await this.auditoria.registrar(trx, {
        accion: 'horario.actualizar',
        recursoTipo: 'horario',
        recursoId: profesionalId,
        detalle: { franjas: franjas.length },
      });
      return this.repo.horarios(trx, sesion.tenant.id, profesionalId);
    });
  }

  // ── Bloqueos (HU-2.12/2.13) ───────────────────────────────────────────

  async listarBloqueos(e: { limite: number; cursor?: string }): Promise<Pagina<BloqueoEntidad>> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.bloqueos(trx, sesion.tenant.id, profesionalId, {
        despuesInicio: decodificado?.k ?? null,
        despuesId: decodificado?.id ?? null,
        limite: e.limite + 1,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultimo = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor: hayMas && ultimo ? this.cursor.codificar(ultimo.inicio, ultimo.id) : null,
      };
    });
  }

  /**
   * HU-2.12: sobre un turno vigente u otro bloqueo → 409 INTERVALO_OCUPADO.
   * El pre-chequeo cubre el caso común; la exclusión gist cubre la carrera.
   */
  async crearBloqueo(e: { inicio: string; fin: string; motivo?: string }): Promise<BloqueoEntidad> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    const inicio = instante(e.inicio, 'inicio');
    const fin = instante(e.fin, 'fin');
    if (inicio.getTime() >= fin.getTime())
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'inicio debe ser anterior a fin');
    const inicioIso = inicio.toISOString();
    const finIso = fin.toISOString();
    const motivo = e.motivo?.trim() || null;
    return this.runner.runEnTenant(async (trx) => {
      if (await this.repo.existeOcupacion(trx, sesion.tenant.id, profesionalId, inicioIso, finIso))
        throw new ErrorAgenda('INTERVALO_OCUPADO');
      const bloqueo = await this.repo.crearBloqueo(trx, sesion.tenant.id, profesionalId, {
        inicio: inicioIso,
        fin: finIso,
        motivo,
      });
      await this.auditoria.registrar(trx, {
        accion: 'bloqueo.crear',
        recursoTipo: 'bloqueo',
        recursoId: bloqueo.id,
        detalle: { inicio: inicioIso, fin: finIso, motivo },
      });
      return bloqueo;
    });
  }

  /** HU-2.13: liberar el bloqueo (borrado físico; el trigger libera el hueco). */
  async borrarBloqueo(bloqueoId: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    const profesionalId = this.profesionalDeSesion(sesion);
    await this.runner.runEnTenant(async (trx) => {
      const borrado = await this.repo.borrarBloqueo(
        trx,
        sesion.tenant.id,
        profesionalId,
        bloqueoId,
      );
      if (!borrado) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.auditoria.registrar(trx, {
        accion: 'bloqueo.eliminar',
        recursoTipo: 'bloqueo',
        recursoId: bloqueoId,
        detalle: { inicio: borrado.inicio, fin: borrado.fin },
      });
    });
  }
}
