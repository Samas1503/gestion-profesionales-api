import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import { ClinicaRepository } from '../repositories/clinica.repository';
import { DefinicionVersion } from '../entities/clinica.entity';

/**
 * Materialización del cierre de un encuentro (RN-4.13/RN-4B.13/16/26/27/28/29/30):
 * proyección por whitelist explícita de nucleo_destino — nunca reflectiva.
 * Todo corre dentro de la transacción del cierre: cualquier fallo revierte el
 * cierre completo (RN-4.13).
 *
 * Mapeos implementados en esta oleada:
 * - cie10 → hc_diagnosticos (RN-4B.27/30)
 * - opcion_multiple → hc_antecedentes (ambito de validaciones.ambito, RN-4B.16)
 * - opcion_unica reservada clasificacion_diabetes → hc_antecedentes (RN-4B.28/4.19)
 * - texto_largo → hc_alergias / hc_medicaciones (una fila, texto completo, RN-4B.16)
 * - opcion_multiple → hc_procedimientos / hc_derivaciones (una fila por ítem)
 * - texto_largo con validaciones.anota → anota observacion/motivo de las filas
 *   proyectadas por el campo principal de la misma sección, sin crear filas (RN-4B.16)
 */

interface ValorCie10 {
  codigo: string;
  versionCatalogo: string;
  zona?: string;
  lateralidad?: string;
}

@Injectable()
export class MaterializacionService {
  constructor(private readonly repo: ClinicaRepository) {}

  async materializar(
    trx: Trx,
    datos: {
      encuentroId: string;
      historiaId: string;
      definicion: DefinicionVersion;
      documento: Record<string, unknown>;
    },
  ): Promise<{ diagnosticos: number }> {
    const { encuentroId, historiaId, definicion, documento } = datos;
    let diagnosticos = 0;

    for (const seccion of definicion.secciones) {
      // Anotaciones de la sección: texto_largo que anota columnas de las filas
      // proyectadas por el campo principal (nunca crea filas propias).
      const anotaciones = seccion.campos.filter(
        (c) =>
          c.tipo === 'texto_largo' &&
          c.nucleoDestino &&
          typeof c.validaciones?.anota === 'string' &&
          typeof documento[c.codigo] === 'string' &&
          (documento[c.codigo] as string).trim().length > 0,
      );

      for (const campo of seccion.campos) {
        if (!campo.nucleoDestino) continue;
        const valor = documento[campo.codigo];
        if (valor === undefined || valor === null) continue;
        const anota = anotaciones.find((a) => a.nucleoDestino === campo.nucleoDestino);
        const textoAnota = anota ? (documento[anota.codigo] as string).trim() : null;
        const columnaAnota = anota ? (anota.validaciones?.anota as string) : null;

        switch (campo.nucleoDestino) {
          case 'hc_diagnosticos': {
            if (campo.tipo !== 'cie10') break;
            const items: ValorCie10[] = Array.isArray(valor)
              ? (valor as ValorCie10[])
              : [valor as ValorCie10];
            for (const item of items) {
              // La pareja zona/lateralidad va junta o no va (CHECK de la tabla lo refuerza).
              const zona = item.zona && item.zona.length > 0 ? item.zona : null;
              const lateralidad =
                item.lateralidad && item.lateralidad.length > 0 ? item.lateralidad : null;
              await this.repo.insertarDiagnostico(trx, {
                historiaId,
                encuentroId,
                codigo: item.codigo,
                versionCatalogo: item.versionCatalogo,
                zonaCodigo: zona,
                lateralidad,
              });
              diagnosticos += 1;
            }
            break;
          }
          case 'hc_antecedentes': {
            if (campo.tipo === 'opcion_multiple' && Array.isArray(valor)) {
              const ambito =
                (campo.validaciones?.ambito as 'personal' | 'familiar' | undefined) ?? 'personal';
              for (const itemCodigo of valor as string[]) {
                await this.repo.insertarAntecedente(trx, {
                  historiaId,
                  encuentroId,
                  itemCodigo,
                  ambito,
                  familiar: null,
                  observacion: columnaAnota === 'observacion' ? textoAnota : null,
                });
              }
            } else if (campo.tipo === 'opcion_unica' && typeof valor === 'string') {
              // Dominio reservado de clasificación de diabetes (RN-4B.28): una
              // fila, item_codigo = valor del dominio, ambito personal. No es
              // un diagnóstico: nunca deriva hc_diagnosticos ni códigos internos.
              if (campo.codigo === 'clasificacion_diabetes') {
                await this.repo.insertarAntecedente(trx, {
                  historiaId,
                  encuentroId,
                  itemCodigo: valor,
                  ambito: 'personal',
                  familiar: null,
                  observacion: null,
                });
              }
            }
            // texto_largo con hc_antecedentes es anotación pura: no crea filas.
            break;
          }
          case 'hc_alergias': {
            if (campo.tipo === 'texto_largo' && typeof valor === 'string' && valor.trim()) {
              await this.repo.insertarAlergia(trx, {
                historiaId,
                encuentroId,
                sustancia: valor.trim().slice(0, 300),
              });
            }
            break;
          }
          case 'hc_medicaciones': {
            if (campo.tipo === 'texto_largo' && typeof valor === 'string' && valor.trim()) {
              await this.repo.insertarMedicacion(trx, {
                historiaId,
                encuentroId,
                medicamento: valor.trim().slice(0, 300),
                dosis: null,
                frecuencia: null,
              });
            }
            break;
          }
          case 'hc_procedimientos': {
            if (campo.tipo === 'opcion_multiple' && Array.isArray(valor)) {
              for (const itemCodigo of valor as string[]) {
                await this.repo.insertarProcedimiento(trx, {
                  historiaId,
                  encuentroId,
                  procedimientoCodigo: itemCodigo,
                  lateralidad: null,
                  detalle: null,
                });
              }
            }
            break;
          }
          case 'hc_derivaciones': {
            if (campo.tipo === 'opcion_multiple' && Array.isArray(valor)) {
              for (const destino of valor as string[]) {
                await this.repo.insertarDerivacion(trx, {
                  historiaId,
                  encuentroId,
                  destino,
                  motivo: columnaAnota === 'motivo' ? textoAnota : null,
                  proximoControl: null,
                });
              }
            }
            break;
          }
          default:
            break;
        }
      }
    }

    return { diagnosticos };
  }
}
