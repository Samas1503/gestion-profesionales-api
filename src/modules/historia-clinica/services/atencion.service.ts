import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Sesion } from '../../../common/contexto/contexto-request';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { HistoriasService } from './historias.service';

/** Comparación normalizada de especialidad de texto libre (RN-4B.27): sin
 * espacios extra, minúsculas y sin tildes. */
function normalizarEspecialidad(texto: string): string {
  return texto.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
}

/**
 * Inicio de atención desde turno (RN-4.22/RN-4.23/RN-4.24, HU-4.18/HU-4.19):
 * - una sola transacción; el interceptor de idempotencia resuelve la repetición
 *   con la misma clave y la unicidad de encuentros.turno_id la concurrencia;
 * - la comprobación del encuentro existente va antes del estado del turno: si
 *   agenda cancela después de creado, la repetición recupera la atención;
 * - atendible = estado distinto de cancelado (nuevo/confirmado del runtime
 *   vigente; reservado existe en el enum por compatibilidad);
 * - nunca crea otro paciente ni inventa motivo ni tipo de turno: el motivo lo
 *   informa el profesional y el tipo nace de la historia (RN-4.24);
 * - iniciar la atención no modifica el estado del turno.
 */
@Injectable()
export class AtencionService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly historias: HistoriasService,
  ) {}

  async iniciarAtencion(
    turnoId: string,
    body: { motivo: string; tiempoEvolucion?: string; plantillaVersionId?: string },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';
    if (motivo.length < 1 || motivo.length > 2000) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es obligatorio (1 a 2.000)');
    }
    if (body.tiempoEvolucion !== undefined && body.tiempoEvolucion.length > 200) {
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'tiempoEvolucion admite hasta 200 caracteres');
    }
    return this.runner.runEnTenant(async (trx) => {
      const turno = await this.repo.turnoPorId(trx, turnoId);
      if (!turno || turno.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }

      // Paso 1 de RN-4.22: si ya tiene encuentro no se crea ni modifica nada,
      // sin evaluar el estado actual del turno. Devuelve la atención existente.
      const existente = await this.repo.encuentroPorTurno(trx, turnoId);
      if (existente) {
        const historiaActual = await this.repo.historiaPorId(trx, existente.historiaId);
        return {
          turnoId,
          pacienteId: turno.pacienteId,
          historiaId: existente.historiaId,
          numeroHistoria: historiaActual?.numeroHistoria ?? null,
          encuentroId: existente.id,
          historiaCreada: false,
          encuentroCreado: false,
          encuentro: {
            tipo: existente.tipo,
            estado: existente.estado,
            plantillaVersionId: existente.plantillaVersionId,
          },
        };
      }

      // Sin encuentro: el turno debe estar atendible (estado distinto de
      // cancelado) y tener paciente de la reserva.
      if (!turno.pacienteId || turno.estado === 'cancelado') {
        throw new ErrorDeDominio('TURNO_NO_ATENDIBLE');
      }

      // Obtener o crear la historia de forma atómica: la unicidad
      // (tenant, paciente, profesional) resuelve el conflicto y se relee la
      // fila ganadora; el lock por documento serializa altas concurrentes.
      // El lock por la clave de la historia serializa altas concurrentes.
      await this.repo.lockParDocumento(trx, turno.pacienteId, profesionalId);
      let historiaCreada = false;
      let historia = await this.repo.historiaPorPacienteProfesional(
        trx,
        turno.pacienteId,
        profesionalId,
      );
      if (!historia) {
        const insertada = await this.repo.crearHistoria(trx, turno.pacienteId, profesionalId);
        if (insertada) {
          historia = insertada;
          historiaCreada = true;
          await this.auditoria.registrar(trx, {
            accion: 'historia.crear',
            recursoTipo: 'historia_clinica',
            recursoId: historia.id,
          });
        } else {
          // Carrera de altas: la unicidad resolvió el conflicto y se relee la
          // fila ganadora (RN-4.22 paso 3).
          historia = await this.repo.historiaPorPacienteProfesional(
            trx,
            turno.pacienteId,
            profesionalId,
          );
          if (!historia) throw new ErrorDeDominio('ERROR_INTERNO');
        }
      }

      // La fila de la historia se bloquea antes de decidir el tipo: dos
      // inicios concurrentes no leen ambos «sin encuentros previos».
      await this.repo.lockHistoria(trx, historia.id);
      const previos = await this.repo.contarEncuentrosDeHistoria(trx, historia.id);
      const tipo = previos === 0 ? 'evaluacion_inicial' : 'control';

      // Resolución de la plantilla (RN-4B.27): explícita valida publicada del
      // tenant sin exigir coincidencia de especialidad; implícita autoresuelve
      // solo con exactamente una candidata compatible con las especialidades.
      let versionId: string;
      if (body.plantillaVersionId) {
        const version = await this.repo.versionPorId(trx, body.plantillaVersionId);
        if (!version || version.estado !== 'publicada') {
          throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
        }
        versionId = version.id;
      } else {
        const especialidades = (
          await this.repo.especialidadesDeProfesional(trx, profesionalId)
        ).map(normalizarEspecialidad);
        const plantillas = await this.repo.plantillasTodas(trx);
        const candidatas: string[] = [];
        for (const plantilla of plantillas) {
          if (!plantilla.especialidad) continue;
          if (!especialidades.includes(normalizarEspecialidad(plantilla.especialidad))) continue;
          const vigente = await this.repo.versionVigente(trx, plantilla.id);
          if (vigente) candidatas.push(vigente.id);
        }
        if (candidatas.length !== 1) {
          throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
        }
        versionId = candidatas[0];
      }

      const encuentro = await this.repo.crearEncuentro(trx, {
        historiaId: historia.id,
        profesionalId,
        turnoId,
        tipo,
        motivo,
        tiempoEvolucion: body.tiempoEvolucion ?? null,
        plantillaVersionId: versionId,
      });
      await this.auditoria.registrar(trx, {
        accion: 'turno.iniciar_atencion',
        recursoTipo: 'encuentro',
        recursoId: encuentro.id,
      });
      return {
        turnoId,
        pacienteId: turno.pacienteId,
        historiaId: historia.id,
        numeroHistoria: historia.numeroHistoria,
        encuentroId: encuentro.id,
        historiaCreada,
        encuentroCreado: true,
        encuentro: {
          tipo: encuentro.tipo,
          estado: encuentro.estado,
          plantillaVersionId: encuentro.plantillaVersionId,
        },
      };
    });
  }
}
