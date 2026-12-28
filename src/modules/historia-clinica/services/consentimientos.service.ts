import { Injectable } from '@nestjs/common';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Sesion } from '../../../common/contexto/contexto-request';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { HistoriasService } from './historias.service';

/**
 * Consentimientos informados (HU-4.13/4.14, RN-4.23/4.24): registro atómico
 * con firma embebida y revocación con motivo obligatorio; la fila queda como
 * evidencia histórica y nunca se elimina.
 */
@Injectable()
export class ConsentimientosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: ClinicaRepository,
    private readonly auditoria: AuditoriaService,
    private readonly historias: HistoriasService,
  ) {}

  async crearConsentimiento(
    pacienteId: string,
    body: {
      plantillaVersionId: string;
      procedimientos: string[];
      autorizaFotos: boolean;
      historiaId?: string;
      responsableId?: string;
      observaciones?: string;
      firma: { firmante: 'paciente' | 'responsable'; trazo?: unknown; imagenRef?: string };
    },
    sesion: Sesion,
  ) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (!Array.isArray(body.procedimientos) || body.procedimientos.length === 0)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'procedimientos es obligatorio');
    if (typeof body.autorizaFotos !== 'boolean')
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'autorizaFotos es obligatorio (explícito)');
    if (!body.firma || typeof body.firma !== 'object') throw new ErrorDeDominio('FIRMA_FALTANTE');
    if (!body.firma.trazo && !body.firma.imagenRef) throw new ErrorDeDominio('FIRMA_FALTANTE');
    return this.runner.runEnTenant(async (trx) => {
      const paciente = await this.repo.pacientePorId(trx, pacienteId);
      if (!paciente) throw new ErrorDeDominio('NO_ENCONTRADO');

      const version = await this.repo.consentimientoPlantillaVersion(trx, body.plantillaVersionId);
      if (!version || version.estado !== 'publicada') {
        throw new ErrorDeDominio('PLANTILLA_NO_VIGENTE');
      }
      const permitidos = new Set(version.procedimientos);
      for (const proc of body.procedimientos) {
        if (!permitidos.has(proc)) {
          throw new ErrorDeDominio(
            'SOLICITUD_INVALIDA',
            'procedimiento fuera de las opciones de la plantilla',
          );
        }
      }
      let historiaId: string | null = null;
      if (body.historiaId) {
        const historia = await this.repo.historiaPorId(trx, body.historiaId);
        if (!historia || historia.profesionalId !== profesionalId)
          throw new ErrorDeDominio('NO_ENCONTRADO');
        if (historia.pacienteId !== pacienteId)
          throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'la historia no es de este paciente');
        historiaId = historia.id;
      }
      const consentimiento = await this.repo.crearConsentimiento(trx, {
        pacienteId,
        historiaId,
        profesionalId,
        plantillaVersionId: body.plantillaVersionId,
        procedimientos: body.procedimientos,
        autorizaFotos: body.autorizaFotos,
        responsableId: body.responsableId ?? null,
        observaciones: body.observaciones ?? null,
      });
      await this.repo.crearFirma(trx, {
        encuentroId: null,
        consentimientoId: consentimiento.id,
        firmante: body.firma.firmante,
        trazo: body.firma.trazo ?? null,
        imagenRef: body.firma.imagenRef ?? null,
      });
      await this.auditoria.registrar(trx, {
        accion: 'consentimiento.registrar',
        recursoTipo: 'consentimiento',
        recursoId: consentimiento.id,
      });
      return consentimiento;
    });
  }

  async revocarConsentimiento(consentimientoId: string, body: { motivo: string }, sesion: Sesion) {
    const profesionalId = this.historias.profesionalDeSesion(sesion);
    if (!body.motivo || body.motivo.trim().length === 0 || body.motivo.length > 300)
      throw new ErrorDeDominio('SOLICITUD_INVALIDA', 'motivo es obligatorio (1 a 300)');
    return this.runner.runEnTenant(async (trx) => {
      const consentimiento = await this.repo.consentimientoPorId(trx, consentimientoId);
      if (!consentimiento || consentimiento.profesionalId !== profesionalId) {
        throw new ErrorDeDominio('NO_ENCONTRADO');
      }
      if (consentimiento.estado === 'revocado') {
        throw new ErrorDeDominio('CONFLICTO', 'el consentimiento ya está revocado');
      }
      await this.repo.revocarConsentimiento(trx, consentimientoId, body.motivo);
      await this.auditoria.registrar(trx, {
        accion: 'consentimiento.revocar',
        recursoTipo: 'consentimiento',
        recursoId: consentimientoId,
      });
      return { id: consentimientoId, estado: 'revocado' as const };
    });
  }

  async consentimientoVigenteTexto() {
    return this.runner.runEnTenant(async (trx) => {
      const vigente = await this.repo.consentimientoPlantillaVigente(trx);
      if (!vigente) throw new ErrorDeDominio('NO_ENCONTRADO');
      return vigente;
    });
  }
}
