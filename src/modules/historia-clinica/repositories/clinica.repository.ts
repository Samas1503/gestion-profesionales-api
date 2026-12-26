import { Injectable } from '@nestjs/common';
import { Trx } from '../../../database/db-driver';
import {
  AfeccionVigenteEntidad,
  ConsentimientoEntidad,
  DefinicionVersion,
  EncuentroEntidad,
  EntradaEntidad,
  EstadoVersion,
  HistoriaEntidad,
  PacienteClinicoEntidad,
} from '../entities/clinica.entity';

/** Acceso SQL del núcleo clínico. Todas las consultas corren dentro del schema
 * tenant fijado por TransactionRunner (ADR 0020); RLS aplica el alcance del
 * profesional como defensa en profundidad. */
/** PGlite propaga el SQLSTATE crudo dentro de la transacción (`code`) y el
 * driver lo envuelve como ErrorDeBaseDeDatos (`codigo`); se reconocen ambas. */
export function esCodigoPg(error: unknown, sqlstate: string): boolean {
  const pg = error as { codigo?: string; code?: string; cause?: { code?: string } };
  return pg?.codigo === sqlstate || pg?.code === sqlstate || pg?.cause?.code === sqlstate;
}

@Injectable()
export class ClinicaRepository {
  // ---------------------------------------------------------------- pacientes
  /** Búsqueda exacta cross-professional por documento (spec 6.8): función
   * tenant-local SECURITY DEFINER que devuelve solo los campos de la lista
   * blanca. El profesional no necesita vínculo previo: el alta clínica exige
   * descubrir pacientes atendidos antes por otros para no duplicar identidad. */
  async pacientePorDocumento(
    trx: Trx,
    documentoTipo: string,
    documentoNumero: string,
  ): Promise<PacienteClinicoEntidad | null> {
    const filas = await trx.query<PacienteClinicoEntidad>(
      `select id, documento_tipo as "documentoTipo", documento_numero as "documentoNumero",
              nombre_completo as "nombreCompleto", telefono
       from buscar_paciente_por_documento($1, $2)`,
      [documentoTipo, documentoNumero],
    );
    return filas[0] ?? null;
  }

  async pacientePorId(trx: Trx, id: string): Promise<PacienteClinicoEntidad | null> {
    const filas = await trx.query<PacienteClinicoEntidad>(
      `select id, documento_tipo as "documentoTipo", documento_numero as "documentoNumero",
              nombre_completo as "nombreCompleto", telefono,
              fecha_nacimiento::text as "fechaNacimiento", ocupacion
       from pacientes where id = $1 and eliminado_en is null`,
      [id],
    );
    return filas[0] ?? null;
  }

  /** Alta clínica del paciente (spec 6.8): sin INSERT directo; la función
   * tenant-local SECURITY DEFINER registra la identidad. Devuelve null si el
   * documento ya existe (violación de unicidad propagada por la función). */
  async crearPaciente(
    trx: Trx,
    datos: {
      documentoTipo: string;
      documentoNumero: string;
      nombreCompleto?: string | null;
      telefono?: string | null;
      fechaNacimiento?: string | null;
      ocupacion?: string | null;
    },
  ): Promise<PacienteClinicoEntidad | null> {
    let id: string | null = null;
    try {
      const filas = await trx.query<{ registrar_paciente: string }>(
        `select registrar_paciente($1, $2, $3, $4, $5::date, $6)`,
        [
          datos.documentoTipo,
          datos.documentoNumero,
          datos.nombreCompleto ?? null,
          datos.telefono ?? null,
          datos.fechaNacimiento ?? null,
          datos.ocupacion ?? null,
        ],
      );
      id = filas[0]?.registrar_paciente ?? null;
    } catch (error) {
      if (esCodigoPg(error, '23505')) return null;
      throw error;
    }
    if (!id) return null;
    // La fila nueva todavía no es visible por RLS (sin vínculo): la respuesta
    // se construye con los datos normalizados de entrada, que son el contenido
    // exacto insertado por la función.
    return {
      id,
      documentoTipo: datos.documentoTipo,
      documentoNumero: datos.documentoNumero,
      nombreCompleto: datos.nombreCompleto ?? null,
      telefono: datos.telefono ?? null,
      fechaNacimiento: datos.fechaNacimiento ?? null,
      ocupacion: datos.ocupacion ?? null,
    } as PacienteClinicoEntidad;
  }

  async actualizarPaciente(
    trx: Trx,
    id: string,
    datos: Partial<{
      nombreCompleto: string | null;
      telefono: string | null;
      fechaNacimiento: string | null;
      ocupacion: string | null;
    }>,
  ): Promise<void> {
    const sets: string[] = [];
    const params: unknown[] = [id];
    const mapa: Record<string, string> = {
      nombreCompleto: 'nombre_completo',
      telefono: 'telefono',
      fechaNacimiento: 'fecha_nacimiento',
      ocupacion: 'ocupacion',
    };
    for (const [clave, columna] of Object.entries(mapa)) {
      if (clave in datos) {
        params.push((datos as Record<string, unknown>)[clave]);
        sets.push(`${columna} = $${params.length}`);
      }
    }
    if (sets.length === 0) return;
    await trx.query(`update pacientes set ${sets.join(', ')} where id = $1`, params);
  }

  /** Paciente vinculado al profesional: turno (cualquier estado activo) o historia. */
  async pacienteVinculado(trx: Trx, pacienteId: string, profesionalId: string): Promise<boolean> {
    const filas = await trx.query<{ ok: boolean }>(
      `select exists(
         select 1 from turnos t
         where t.paciente_id = $1 and t.profesional_id = $2 and t.eliminado_en is null
         union all
         select 1 from historias_clinicas h
         where h.paciente_id = $1 and h.profesional_id = $2
       ) as ok`,
      [pacienteId, profesionalId],
    );
    return filas[0]?.ok === true;
  }

  // ---------------------------------------------------------------- historias
  async historiaPorPacienteProfesional(
    trx: Trx,
    pacienteId: string,
    profesionalId: string,
  ): Promise<HistoriaEntidad | null> {
    const filas = await trx.query<HistoriaEntidad>(
      `select id, paciente_id as "pacienteId", profesional_id as "profesionalId",
              numero_historia as "numeroHistoria", creado_en as "creadoEn"
       from historias_clinicas
       where paciente_id = $1 and profesional_id = $2`,
      [pacienteId, profesionalId],
    );
    return filas[0] ?? null;
  }

  /** Inserta la historia o devuelve null si la clave (tenant, paciente,
   * profesional) ya existe: ON CONFLICT evita abortar la transacción del
   * llamador y la unicidad actúa como resolución de conflicto (RN-4.22). */
  async crearHistoria(
    trx: Trx,
    pacienteId: string,
    profesionalId: string,
  ): Promise<HistoriaEntidad | null> {
    const filas = await trx.query<HistoriaEntidad>(
      `insert into historias_clinicas (tenant_id, paciente_id, profesional_id)
       values ((select app.current_tenant_id()), $1, $2)
       on conflict (tenant_id, paciente_id, profesional_id) do nothing
       returning id, paciente_id as "pacienteId", profesional_id as "profesionalId",
                 numero_historia as "numeroHistoria", creado_en as "creadoEn"`,
      [pacienteId, profesionalId],
    );
    return filas[0] ?? null;
  }

  async historiaPorId(trx: Trx, id: string): Promise<HistoriaEntidad | null> {
    const filas = await trx.query<HistoriaEntidad>(
      `select id, paciente_id as "pacienteId", profesional_id as "profesionalId",
              numero_historia as "numeroHistoria", creado_en as "creadoEn"
       from historias_clinicas where id = $1`,
      [id],
    );
    return filas[0] ?? null;
  }

  /** Obtiene la historia o la crea con lock por documento (RN-4.22). */
  async lockParDocumento(trx: Trx, documentoTipo: string, documentoNumero: string): Promise<void> {
    await trx.query('select pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      documentoTipo,
      documentoNumero,
    ]);
  }

  // ---------------------------------------------------------------- entradas
  async crearEntrada(
    trx: Trx,
    datos: {
      historiaId: string;
      encuentroId: string | null;
      profesionalId: string;
      nota: string;
      corrigeEntradaId: string | null;
      datos: Record<string, unknown> | null;
    },
  ): Promise<{ id: string; creadoEn: string }> {
    const filas = await trx.query<{ id: string; creadoEn: string }>(
      `insert into entradas_historia (
         tenant_id, historia_id, encuentro_id, profesional_id, nota, corrige_entrada_id, datos
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6::jsonb)
       returning id, creado_en as "creadoEn"`,
      [
        datos.historiaId,
        datos.encuentroId,
        datos.profesionalId,
        datos.nota,
        datos.corrigeEntradaId,
        datos.datos ? JSON.stringify(datos.datos) : null,
      ],
    );
    return filas[0];
  }

  async crearFicha(
    trx: Trx,
    historiaId: string,
    entradaId: string,
    zona: string,
    detalle: string | null,
  ): Promise<{ id: string }> {
    const filas = await trx.query<{ id: string }>(
      `insert into fichas_graficas (tenant_id, historia_id, entrada_id, zona, detalle)
       values ((select app.current_tenant_id()), $1, $2, $3, $4)
       returning id`,
      [historiaId, entradaId, zona, detalle],
    );
    return filas[0];
  }

  async entradasDeHistoria(trx: Trx, historiaId: string): Promise<EntradaEntidad[]> {
    const entradas = await trx.query<Omit<EntradaEntidad, 'fichas'> & { creado_en: string }>(
      `select id, historia_id as "historiaId", encuentro_id as "encuentroId",
              profesional_id as "profesionalId", nota,
              corrige_entrada_id as "corrigeEntradaId", datos,
              creado_en as "creadoEn",
              (select e2.id from entradas_historia e2
               where e2.tenant_id = entradas_historia.tenant_id
                 and e2.corrige_entrada_id = entradas_historia.id limit 1) as "corregidaPor"
       from entradas_historia
       where historia_id = $1
       order by creado_en asc, id asc`,
      [historiaId],
    );
    if (entradas.length === 0) return [];
    const fichas = await trx.query<{
      id: string;
      entradaId: string;
      zona: string;
      detalle: string | null;
    }>(
      `select id, entrada_id as "entradaId", zona, detalle
       from fichas_graficas
       where entrada_id = any($1::uuid[])
       order by creado_en asc`,
      [entradas.map((e) => e.id)],
    );
    return entradas.map((e) => ({
      ...e,
      fichas: fichas
        .filter((f) => f.entradaId === e.id)
        .map((f) => ({ id: f.id, zona: f.zona, detalle: f.detalle })),
    }));
  }

  async entradaPorId(
    trx: Trx,
    entradaId: string,
  ): Promise<{ id: string; historiaId: string; profesionalId: string } | null> {
    const filas = await trx.query<{ id: string; historiaId: string; profesionalId: string }>(
      `select id, historia_id as "historiaId", profesional_id as "profesionalId"
       from entradas_historia where id = $1`,
      [entradaId],
    );
    return filas[0] ?? null;
  }

  // ---------------------------------------------------------------- encuentros
  async crearEncuentro(
    trx: Trx,
    datos: {
      historiaId: string;
      profesionalId: string;
      turnoId: string | null;
      tipo: string;
      motivo: string;
      tiempoEvolucion: string | null;
      plantillaVersionId: string;
    },
  ): Promise<EncuentroEntidad> {
    const filas = await trx.query<EncuentroEntidad>(
      `insert into encuentros (
         tenant_id, historia_id, profesional_id, turno_id, tipo, motivo,
         tiempo_evolucion, plantilla_version_id
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6, $7)
       returning id, historia_id as "historiaId", profesional_id as "profesionalId",
                 turno_id as "turnoId", tipo, motivo,
                 tiempo_evolucion as "tiempoEvolucion",
                 plantilla_version_id as "plantillaVersionId", estado,
                 cerrado_en as "cerradoEn", creado_en as "creadoEn"`,
      [
        datos.historiaId,
        datos.profesionalId,
        datos.turnoId,
        datos.tipo,
        datos.motivo,
        datos.tiempoEvolucion,
        datos.plantillaVersionId,
      ],
    );
    return filas[0];
  }

  async encuentroPorId(trx: Trx, id: string): Promise<EncuentroEntidad | null> {
    const filas = await trx.query<EncuentroEntidad>(
      `select id, historia_id as "historiaId", profesional_id as "profesionalId",
              turno_id as "turnoId", tipo, motivo,
              tiempo_evolucion as "tiempoEvolucion",
              plantilla_version_id as "plantillaVersionId", estado,
              cerrado_en as "cerradoEn", creado_en as "creadoEn"
       from encuentros where id = $1`,
      [id],
    );
    return filas[0] ?? null;
  }

  async encuentroPorTurno(trx: Trx, turnoId: string): Promise<EncuentroEntidad | null> {
    const filas = await trx.query<EncuentroEntidad>(
      `select id, historia_id as "historiaId", profesional_id as "profesionalId",
              turno_id as "turnoId", tipo, motivo,
              tiempo_evolucion as "tiempoEvolucion",
              plantilla_version_id as "plantillaVersionId", estado,
              cerrado_en as "cerradoEn", creado_en as "creadoEn"
       from encuentros where turno_id = $1`,
      [turnoId],
    );
    return filas[0] ?? null;
  }

  async encuentrosDeHistoria(trx: Trx, historiaId: string): Promise<EncuentroEntidad[]> {
    return trx.query<EncuentroEntidad>(
      `select id, historia_id as "historiaId", profesional_id as "profesionalId",
              turno_id as "turnoId", tipo, motivo,
              tiempo_evolucion as "tiempoEvolucion",
              plantilla_version_id as "plantillaVersionId", estado,
              cerrado_en as "cerradoEn", creado_en as "creadoEn"
       from encuentros where historia_id = $1 order by creado_en asc`,
      [historiaId],
    );
  }

  /** Especialidades declaradas del legajo del profesional (RN-4B.27). */
  async especialidadesDeProfesional(trx: Trx, profesionalId: string): Promise<string[]> {
    const filas = await trx.query<{ especialidades: string[] }>(
      `select especialidades from profesionales where id = $1`,
      [profesionalId],
    );
    return filas[0]?.especialidades ?? [];
  }

  /** Bloqueo transaccional de la historia para decidir el tipo del encuentro
   * sin carrera entre inicios concurrentes (RN-4.22 paso 3). Se implementa con
   * lock advisory porque historias_clinicas es append-only: FOR UPDATE exigiría
   * el privilegio UPDATE que el modelo niega deliberadamente a app_user. */
  async lockHistoria(trx: Trx, historiaId: string): Promise<void> {
    await trx.query(`select pg_advisory_xact_lock(hashtext('historia'), hashtext($1))`, [
      historiaId,
    ]);
  }

  async contarEncuentrosDeHistoria(trx: Trx, historiaId: string): Promise<number> {
    const filas = await trx.query<{ total: number }>(
      `select count(*)::int as total from encuentros where historia_id = $1`,
      [historiaId],
    );
    return filas[0]?.total ?? 0;
  }

  async cerrarEncuentro(trx: Trx, id: string): Promise<void> {
    await trx.query(`update encuentros set estado = 'cerrado', cerrado_en = now() where id = $1`, [
      id,
    ]);
  }

  // ---------------------------------------------------------------- respuestas
  async respuestasDeEncuentro(trx: Trx, encuentroId: string): Promise<Record<string, unknown>> {
    const filas = await trx.query<{ respuestas: Record<string, unknown> }>(
      `select respuestas from hc_respuestas where encuentro_id = $1`,
      [encuentroId],
    );
    return filas[0]?.respuestas ?? {};
  }

  async guardarRespuestas(
    trx: Trx,
    encuentroId: string,
    plantillaVersionId: string,
    documento: Record<string, unknown>,
    actualizadoPor: string,
  ): Promise<void> {
    await trx.query(
      `insert into hc_respuestas (tenant_id, encuentro_id, plantilla_version_id, respuestas, actualizado_por)
       values ((select app.current_tenant_id()), $1, $2, $3::jsonb, $4)
       on conflict (tenant_id, encuentro_id)
       do update set respuestas = $3::jsonb, actualizado_en = now(), actualizado_por = $4`,
      [encuentroId, plantillaVersionId, JSON.stringify(documento), actualizadoPor],
    );
  }

  // ------------------------------------------------------------- núcleo hc_*
  async insertarDiagnostico(
    trx: Trx,
    fila: {
      historiaId: string;
      encuentroId: string;
      codigo: string;
      versionCatalogo: string;
      zonaCodigo: string | null;
      lateralidad: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into hc_diagnosticos (
         tenant_id, historia_id, encuentro_id, codigo, version_catalogo, zona_codigo, lateralidad
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6)`,
      [
        fila.historiaId,
        fila.encuentroId,
        fila.codigo,
        fila.versionCatalogo,
        fila.zonaCodigo,
        fila.lateralidad,
      ],
    );
  }

  async insertarAntecedente(
    trx: Trx,
    fila: {
      historiaId: string;
      encuentroId: string;
      itemCodigo: string;
      ambito: 'personal' | 'familiar';
      familiar: string | null;
      observacion: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into hc_antecedentes (
         tenant_id, historia_id, encuentro_id, item_codigo, ambito, familiar, observacion
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6)`,
      [
        fila.historiaId,
        fila.encuentroId,
        fila.itemCodigo,
        fila.ambito,
        fila.familiar,
        fila.observacion,
      ],
    );
  }

  async insertarAlergia(
    trx: Trx,
    fila: { historiaId: string; encuentroId: string; sustancia: string },
  ): Promise<void> {
    await trx.query(
      `insert into hc_alergias (tenant_id, historia_id, encuentro_id, sustancia)
       values ((select app.current_tenant_id()), $1, $2, $3)`,
      [fila.historiaId, fila.encuentroId, fila.sustancia],
    );
  }

  async insertarMedicacion(
    trx: Trx,
    fila: {
      historiaId: string;
      encuentroId: string;
      medicamento: string;
      dosis: string | null;
      frecuencia: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into hc_medicaciones (
         tenant_id, historia_id, encuentro_id, medicamento, dosis, frecuencia
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)`,
      [fila.historiaId, fila.encuentroId, fila.medicamento, fila.dosis, fila.frecuencia],
    );
  }

  async insertarProcedimiento(
    trx: Trx,
    fila: {
      historiaId: string;
      encuentroId: string;
      procedimientoCodigo: string;
      lateralidad: string | null;
      detalle: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into hc_procedimientos (
         tenant_id, historia_id, encuentro_id, procedimiento_codigo, lateralidad, detalle
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)`,
      [fila.historiaId, fila.encuentroId, fila.procedimientoCodigo, fila.lateralidad, fila.detalle],
    );
  }

  async insertarDerivacion(
    trx: Trx,
    fila: {
      historiaId: string;
      encuentroId: string;
      destino: string;
      motivo: string | null;
      proximoControl: string | null;
    },
  ): Promise<void> {
    await trx.query(
      `insert into hc_derivaciones (
         tenant_id, historia_id, encuentro_id, destino, motivo, proximo_control
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)`,
      [fila.historiaId, fila.encuentroId, fila.destino, fila.motivo, fila.proximoControl],
    );
  }

  /** Filas del núcleo no anuladas vinculadas a un encuentro (para respuestas de lectura). */
  async nucleoDeEncuentro(
    trx: Trx,
    encuentroId: string,
  ): Promise<{
    diagnosticos: Record<string, unknown>[];
    antecedentes: Record<string, unknown>[];
    alergias: Record<string, unknown>[];
    medicaciones: Record<string, unknown>[];
    procedimientos: Record<string, unknown>[];
    derivaciones: Record<string, unknown>[];
  }> {
    const consulta = (tabla: string) =>
      trx.query<Record<string, unknown>>(
        `select * from ${tabla} where encuentro_id = $1 and anulado_en is null order by creado_en`,
        [encuentroId],
      );
    const [diagnosticos, antecedentes, alergias, medicaciones, procedimientos, derivaciones] =
      await Promise.all([
        consulta('hc_diagnosticos'),
        consulta('hc_antecedentes'),
        consulta('hc_alergias'),
        consulta('hc_medicaciones'),
        consulta('hc_procedimientos'),
        consulta('hc_derivaciones'),
      ]);
    return { diagnosticos, antecedentes, alergias, medicaciones, procedimientos, derivaciones };
  }

  // ---------------------------------------------------------------- plantillas
  async definicionVersion(trx: Trx, versionId: string): Promise<DefinicionVersion | null> {
    const versiones = await trx.query<{
      id: string;
      plantillaId: string;
      numero: number;
      estado: EstadoVersion;
      jsonSchema: Record<string, unknown> | null;
      especialidad: string;
    }>(
      `select v.id, v.plantilla_id as "plantillaId", v.numero, v.estado,
              v.json_schema as "jsonSchema", p.especialidad
       from plantilla_hc_versiones v
       join plantillas_hc p on p.tenant_id = v.tenant_id and p.id = v.plantilla_id
       where v.id = $1`,
      [versionId],
    );
    const version = versiones[0];
    if (!version) return null;
    const secciones = await trx.query<{
      id: string;
      codigo: string;
      titulo: string;
      orden: number;
      bloqueNucleo: string | null;
    }>(
      `select id, codigo, titulo, orden, bloque_nucleo as "bloqueNucleo"
       from plantilla_hc_secciones where version_id = $1 order by orden`,
      [versionId],
    );
    const resultado: DefinicionVersion = {
      versionId: version.id,
      plantillaId: version.plantillaId,
      numero: version.numero,
      estado: version.estado,
      especialidad: version.especialidad,
      jsonSchema: version.jsonSchema,
      secciones: [],
    };
    for (const seccion of secciones) {
      const campos = await trx.query<{
        codigo: string;
        etiqueta: string;
        tipo: string;
        orden: number;
        obligatorio: boolean;
        opciones: unknown;
        validaciones: Record<string, unknown> | null;
        lateralidad: boolean;
        nucleoDestino: string | null;
        condicionVisible: unknown;
      }>(
        `select codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones,
                lateralidad, nucleo_destino as "nucleoDestino",
                condicion_visible as "condicionVisible"
         from plantilla_hc_campos where seccion_id = $1 order by orden`,
        [seccion.id],
      );
      resultado.secciones.push({
        codigo: seccion.codigo,
        titulo: seccion.titulo,
        orden: seccion.orden,
        bloqueNucleo: seccion.bloqueNucleo,
        campos,
      });
    }
    return resultado;
  }

  async versionVigente(
    trx: Trx,
    plantillaId: string,
  ): Promise<{ id: string; numero: number; estado: EstadoVersion } | null> {
    const filas = await trx.query<{ id: string; numero: number; estado: EstadoVersion }>(
      `select id, numero, estado from plantilla_hc_versiones
       where plantilla_id = $1 and estado = 'publicada'`,
      [plantillaId],
    );
    return filas[0] ?? null;
  }

  async plantillaPorCodigo(
    trx: Trx,
    codigo: string,
  ): Promise<{ id: string; codigo: string; nombre: string; especialidad: string } | null> {
    const filas = await trx.query<{
      id: string;
      codigo: string;
      nombre: string;
      especialidad: string;
    }>(
      `select id, codigo, nombre, especialidad from plantillas_hc
       where codigo = $1 and eliminado_en is null`,
      [codigo],
    );
    return filas[0] ?? null;
  }

  async plantillaPorId(
    trx: Trx,
    id: string,
  ): Promise<{ id: string; codigo: string; nombre: string; especialidad: string } | null> {
    const filas = await trx.query<{
      id: string;
      codigo: string;
      nombre: string;
      especialidad: string;
    }>(
      `select id, codigo, nombre, especialidad from plantillas_hc
       where id = $1 and eliminado_en is null`,
      [id],
    );
    return filas[0] ?? null;
  }

  async plantillasTodas(
    trx: Trx,
  ): Promise<{ id: string; codigo: string; nombre: string; especialidad: string }[]> {
    return trx.query(
      `select id, codigo, nombre, especialidad from plantillas_hc
       where eliminado_en is null order by codigo`,
    );
  }

  async versionesDePlantilla(
    trx: Trx,
    plantillaId: string,
  ): Promise<{ id: string; numero: number; estado: EstadoVersion; publicadaEn: string | null }[]> {
    return trx.query(
      `select id, numero, estado, publicada_en as "publicadaEn"
       from plantilla_hc_versiones where plantilla_id = $1 order by numero`,
      [plantillaId],
    );
  }

  async versionPorId(
    trx: Trx,
    versionId: string,
  ): Promise<{
    id: string;
    plantillaId: string;
    numero: number;
    estado: EstadoVersion;
    publicadaEn: string | null;
  } | null> {
    const filas = await trx.query<{
      id: string;
      plantillaId: string;
      numero: number;
      estado: EstadoVersion;
      publicadaEn: string | null;
    }>(
      `select id, plantilla_id as "plantillaId", numero, estado, publicada_en as "publicadaEn"
       from plantilla_hc_versiones where id = $1`,
      [versionId],
    );
    return filas[0] ?? null;
  }

  async crearPlantilla(
    trx: Trx,
    datos: { codigo: string; nombre: string; especialidad: string },
  ): Promise<{ id: string }> {
    const filas = await trx.query<{ id: string }>(
      `insert into plantillas_hc (tenant_id, codigo, nombre, especialidad)
       values ((select app.current_tenant_id()), $1, $2, $3)
       returning id`,
      [datos.codigo, datos.nombre, datos.especialidad],
    );
    return filas[0];
  }

  async crearVersion(trx: Trx, plantillaId: string): Promise<{ id: string; numero: number }> {
    const filas = await trx.query<{ id: string; numero: number }>(
      `insert into plantilla_hc_versiones (tenant_id, plantilla_id, numero, estado)
       values (
         (select app.current_tenant_id()), $1,
         coalesce((select max(v2.numero) from plantilla_hc_versiones v2 where v2.plantilla_id = $1), 0) + 1,
         'borrador'
       )
       returning id, numero`,
      [plantillaId],
    );
    return filas[0];
  }

  /** Copia la definición completa de una versión a otra (borrador). */
  async copiarDefinicion(trx: Trx, origenId: string, destinoId: string): Promise<void> {
    const secciones = await trx.query<{ id: string }>(
      'select id from plantilla_hc_secciones where version_id = $1 order by orden',
      [origenId],
    );
    for (const seccion of secciones) {
      const nueva = await trx.query<{ id: string }>(
        `insert into plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
         select (select app.current_tenant_id()), $2, codigo, titulo, orden, bloque_nucleo
         from plantilla_hc_secciones where id = $1
         returning id`,
        [seccion.id, destinoId],
      );
      await trx.query(
        `insert into plantilla_hc_campos (
           tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio,
           opciones, validaciones, lateralidad, nucleo_destino, condicion_visible
         )
         select (select app.current_tenant_id()), $2, codigo, etiqueta, tipo, orden, obligatorio,
                opciones, validaciones, lateralidad, nucleo_destino, condicion_visible
         from plantilla_hc_campos where seccion_id = $1`,
        [seccion.id, nueva[0].id],
      );
    }
    await trx.query(
      `insert into plantilla_hc_layouts (tenant_id, version_id, nombre, definicion)
       select (select app.current_tenant_id()), $2, nombre, definicion
       from plantilla_hc_layouts where version_id = $1`,
      [origenId, destinoId],
    );
  }

  /** Reemplazo total de la definición de una versión en borrador: elimina
   * campos, secciones y layouts en una sola operación transaccional del
   * llamador. Solo se invoca tras verificar estado borrador. */
  async borrarDefinicionVersion(trx: Trx, versionId: string): Promise<void> {
    await trx.query(
      `delete from plantilla_hc_campos where seccion_id in
         (select id from plantilla_hc_secciones where version_id = $1)`,
      [versionId],
    );
    await trx.query('delete from plantilla_hc_secciones where version_id = $1', [versionId]);
    await trx.query('delete from plantilla_hc_layouts where version_id = $1', [versionId]);
  }

  async upsertLayout(
    trx: Trx,
    datos: { versionId: string; nombre: string; definicion: unknown },
  ): Promise<void> {
    await trx.query(
      `insert into plantilla_hc_layouts (tenant_id, version_id, nombre, definicion)
       values ((select app.current_tenant_id()), $1, $2, $3::jsonb)`,
      [datos.versionId, datos.nombre, JSON.stringify(datos.definicion ?? {})],
    );
  }

  async seccionPorId(
    trx: Trx,
    versionId: string,
    seccionId: string,
  ): Promise<{ id: string } | null> {
    const filas = await trx.query<{ id: string }>(
      'select id from plantilla_hc_secciones where id = $1 and version_id = $2',
      [seccionId, versionId],
    );
    return filas[0] ?? null;
  }

  async upsertSeccion(
    trx: Trx,
    datos: {
      versionId: string;
      seccionId: string | null;
      codigo: string;
      titulo: string;
      orden: number;
      bloqueNucleo: string | null;
    },
  ): Promise<{ id: string }> {
    if (datos.seccionId) {
      await trx.query(
        `update plantilla_hc_secciones
         set codigo = $3, titulo = $4, orden = $5, bloque_nucleo = $6
         where id = $1 and version_id = $2`,
        [
          datos.seccionId,
          datos.versionId,
          datos.codigo,
          datos.titulo,
          datos.orden,
          datos.bloqueNucleo,
        ],
      );
      return { id: datos.seccionId };
    }
    const filas = await trx.query<{ id: string }>(
      `insert into plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5)
       returning id`,
      [datos.versionId, datos.codigo, datos.titulo, datos.orden, datos.bloqueNucleo],
    );
    return filas[0];
  }

  async upsertCampo(
    trx: Trx,
    datos: {
      seccionId: string;
      campoId: string | null;
      codigo: string;
      etiqueta: string;
      tipo: string;
      orden: number;
      obligatorio: boolean;
      opciones: unknown;
      validaciones: unknown;
      lateralidad: boolean;
      nucleoDestino: string | null;
      condicionVisible: unknown;
    },
  ): Promise<{ id: string }> {
    if (datos.campoId) {
      await trx.query(
        `update plantilla_hc_campos
         set codigo = $3, etiqueta = $4, tipo = $5, orden = $6, obligatorio = $7,
             opciones = $8::jsonb, validaciones = $9::jsonb, lateralidad = $10,
             nucleo_destino = $11, condicion_visible = $12::jsonb
         where id = $1 and seccion_id = $2`,
        [
          datos.campoId,
          datos.seccionId,
          datos.codigo,
          datos.etiqueta,
          datos.tipo,
          datos.orden,
          datos.obligatorio,
          datos.opciones ? JSON.stringify(datos.opciones) : null,
          datos.validaciones ? JSON.stringify(datos.validaciones) : null,
          datos.lateralidad,
          datos.nucleoDestino,
          datos.condicionVisible ? JSON.stringify(datos.condicionVisible) : null,
        ],
      );
      return { id: datos.campoId };
    }
    const filas = await trx.query<{ id: string }>(
      `insert into plantilla_hc_campos (
         tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio,
         opciones, validaciones, lateralidad, nucleo_destino, condicion_visible
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11::jsonb)
       returning id`,
      [
        datos.seccionId,
        datos.codigo,
        datos.etiqueta,
        datos.tipo,
        datos.orden,
        datos.obligatorio,
        datos.opciones ? JSON.stringify(datos.opciones) : null,
        datos.validaciones ? JSON.stringify(datos.validaciones) : null,
        datos.lateralidad,
        datos.nucleoDestino,
        datos.condicionVisible ? JSON.stringify(datos.condicionVisible) : null,
      ],
    );
    return filas[0];
  }

  async eliminarSeccion(trx: Trx, seccionId: string): Promise<void> {
    await trx.query('delete from plantilla_hc_campos where seccion_id = $1', [seccionId]);
    await trx.query('delete from plantilla_hc_secciones where id = $1', [seccionId]);
  }

  async eliminarCampo(trx: Trx, campoId: string): Promise<void> {
    await trx.query('delete from plantilla_hc_campos where id = $1', [campoId]);
  }

  async publicarVersion(trx: Trx, versionId: string, jsonSchema: unknown): Promise<void> {
    await trx.query(
      `update plantilla_hc_versiones
       set estado = 'retirada', retirada_en = now()
       where plantilla_id = (select plantilla_id from plantilla_hc_versiones where id = $1)
         and estado = 'publicada'`,
      [versionId],
    );
    await trx.query(
      `update plantilla_hc_versiones
       set estado = 'publicada', publicada_en = now(), json_schema = $2::jsonb
       where id = $1`,
      [versionId, JSON.stringify(jsonSchema)],
    );
  }

  async retirarVersion(trx: Trx, versionId: string): Promise<void> {
    await trx.query(
      `update plantilla_hc_versiones set estado = 'retirada', retirada_en = now() where id = $1`,
      [versionId],
    );
  }

  async eliminarVersionBorrador(trx: Trx, versionId: string): Promise<void> {
    await trx.query(
      'delete from plantilla_hc_campos where seccion_id in (select id from plantilla_hc_secciones where version_id = $1)',
      [versionId],
    );
    await trx.query('delete from plantilla_hc_layouts where version_id = $1', [versionId]);
    await trx.query('delete from plantilla_hc_secciones where version_id = $1', [versionId]);
    await trx.query('delete from plantilla_hc_versiones where id = $1', [versionId]);
  }

  // ------------------------------------------------------- obligatoriedad
  async obligatoriedadTenant(trx: Trx, plantillaId: string): Promise<Map<string, boolean>> {
    const filas = await trx.query<{ campo_codigo: string; obligatorio: boolean }>(
      `select campo_codigo, obligatorio from plantilla_hc_obligatoriedad_tenant
       where plantilla_id = $1`,
      [plantillaId],
    );
    return new Map(filas.map((f) => [f.campo_codigo, f.obligatorio]));
  }

  async guardarObligatoriedad(
    trx: Trx,
    plantillaId: string,
    campoCodigo: string,
    obligatorio: boolean,
  ): Promise<void> {
    await trx.query(
      `insert into plantilla_hc_obligatoriedad_tenant (tenant_id, plantilla_id, campo_codigo, obligatorio)
       values ((select app.current_tenant_id()), $1, $2, $3)
       on conflict (tenant_id, plantilla_id, campo_codigo)
       do update set obligatorio = $3`,
      [plantillaId, campoCodigo, obligatorio],
    );
  }

  // ---------------------------------------------------------------- firmas
  async crearFirma(
    trx: Trx,
    datos: {
      encuentroId: string | null;
      consentimientoId: string | null;
      firmante: string;
      trazo: unknown;
      imagenRef: string | null;
    },
  ): Promise<{ id: string; firmadoEn: string }> {
    const filas = await trx.query<{ id: string; firmadoEn: string }>(
      `insert into firmas (tenant_id, encuentro_id, consentimiento_id, firmante, trazo, imagen_ref)
       values ((select app.current_tenant_id()), $1, $2, $3, $4::jsonb, $5)
       returning id, firmado_en as "firmadoEn"`,
      [
        datos.encuentroId,
        datos.consentimientoId,
        datos.firmante,
        datos.trazo ? JSON.stringify(datos.trazo) : null,
        datos.imagenRef,
      ],
    );
    return filas[0];
  }

  async firmasDeEncuentro(
    trx: Trx,
    encuentroId: string,
  ): Promise<{ id: string; firmante: string; firmadoEn: string }[]> {
    return trx.query(
      `select id, firmante, firmado_en as "firmadoEn"
       from firmas where encuentro_id = $1 order by firmado_en`,
      [encuentroId],
    );
  }

  // ----------------------------------------------------------- consentimientos
  async consentimientoPlantillaVersion(
    trx: Trx,
    versionId: string,
  ): Promise<{
    id: string;
    estado: string;
    textoLegal: string;
    procedimientos: string[];
    exigeTutorMenor: boolean;
    plantillaId: string;
  } | null> {
    const filas = await trx.query<{
      id: string;
      estado: string;
      textoLegal: string;
      procedimientos: string[];
      exigeTutorMenor: boolean;
      plantillaId: string;
    }>(
      `select v.id, v.estado, v.texto_legal as "textoLegal",
              v.opciones_procedimiento as "procedimientos",
              v.exige_tutor_menor as "exigeTutorMenor",
              v.consentimiento_plantilla_id as "plantillaId"
       from consentimiento_plantilla_versiones v where v.id = $1`,
      [versionId],
    );
    return filas[0] ?? null;
  }

  async consentimientoPlantillaVigente(trx: Trx): Promise<{
    id: string;
    versionId: string;
    numero: number;
    textoLegal: string;
    procedimientos: string[];
    exigeTutorMenor: boolean;
  } | null> {
    const filas = await trx.query<{
      id: string;
      versionId: string;
      numero: number;
      textoLegal: string;
      procedimientos: string[];
      exigeTutorMenor: boolean;
    }>(
      `select p.id, v.id as "versionId", v.numero, v.texto_legal as "textoLegal",
              v.opciones_procedimiento as "procedimientos",
              v.exige_tutor_menor as "exigeTutorMenor"
       from consentimiento_plantillas p
       join consentimiento_plantilla_versiones v
         on v.tenant_id = p.tenant_id and v.consentimiento_plantilla_id = p.id
        and v.estado = 'publicada'
       where p.eliminado_en is null
       order by p.codigo
       limit 1`,
    );
    return filas[0] ?? null;
  }

  async crearConsentimiento(
    trx: Trx,
    datos: {
      pacienteId: string;
      historiaId: string | null;
      profesionalId: string;
      plantillaVersionId: string;
      procedimientos: string[];
      autorizaFotos: boolean;
      responsableId: string | null;
      observaciones: string | null;
    },
  ): Promise<ConsentimientoEntidad> {
    const filas = await trx.query<ConsentimientoEntidad>(
      `insert into consentimientos (
         tenant_id, paciente_id, historia_id, profesional_id, plantilla_version_id,
         procedimientos, autoriza_fotos, responsable_id, observaciones
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       returning id, paciente_id as "pacienteId", historia_id as "historiaId",
                 profesional_id as "profesionalId",
                 plantilla_version_id as "plantillaVersionId", procedimientos,
                 autoriza_fotos as "autorizaFotos", responsable_id as "responsableId",
                 observaciones, estado, revocado_en as "revocadoEn",
                 motivo_revocacion as "motivoRevocacion", creado_en as "creadoEn"`,
      [
        datos.pacienteId,
        datos.historiaId,
        datos.profesionalId,
        datos.plantillaVersionId,
        JSON.stringify(datos.procedimientos),
        datos.autorizaFotos,
        datos.responsableId,
        datos.observaciones,
      ],
    );
    return filas[0];
  }

  async consentimientoPorId(trx: Trx, id: string): Promise<ConsentimientoEntidad | null> {
    const filas = await trx.query<ConsentimientoEntidad>(
      `select id, paciente_id as "pacienteId", historia_id as "historiaId",
              profesional_id as "profesionalId",
              plantilla_version_id as "plantillaVersionId", procedimientos,
              autoriza_fotos as "autorizaFotos", responsable_id as "responsableId",
              observaciones, estado, revocado_en as "revocadoEn",
              motivo_revocacion as "motivoRevocacion", creado_en as "creadoEn"
       from consentimientos where id = $1`,
      [id],
    );
    return filas[0] ?? null;
  }

  async revocarConsentimiento(trx: Trx, id: string, motivo: string): Promise<void> {
    await trx.query(
      `update consentimientos
       set estado = 'revocado', revocado_en = now(), motivo_revocacion = $2
       where id = $1`,
      [id, motivo],
    );
  }

  // ---------------------------------------------------------------- afecciones
  async registrarEventoAfeccion(
    trx: Trx,
    datos: {
      historiaId: string;
      afeccionId: string;
      tipo: string;
      zonaId: string;
      codigoId: string;
      lateralidad: string;
      severidad: string;
      nota: string | null;
      motivo: string | null;
      entradaId: string | null;
      fechaAtencion: string;
      profesionalId: string;
    },
  ): Promise<{ id: string; seq: number }> {
    const filas = await trx.query<{ id: string; seq: number }>(
      `insert into afecciones_eventos (
         tenant_id, historia_id, afeccion_id, tipo, zona_id, codigo_id, lateralidad,
         severidad, nota, motivo, entrada_id, fecha_atencion, profesional_id
       )
       values ((select app.current_tenant_id()), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       returning id, seq`,
      [
        datos.historiaId,
        datos.afeccionId,
        datos.tipo,
        datos.zonaId,
        datos.codigoId,
        datos.lateralidad,
        datos.severidad,
        datos.nota,
        datos.motivo,
        datos.entradaId,
        datos.fechaAtencion,
        datos.profesionalId,
      ],
    );
    return filas[0];
  }

  async afeccionVigente(
    trx: Trx,
    historiaId: string,
    afeccionId: string,
  ): Promise<AfeccionVigenteEntidad | null> {
    const filas = await trx.query<AfeccionVigenteEntidad>(
      `select afeccion_id as "afeccionId", seq, historia_id as "historiaId", estado,
              zona_id as "zonaId", codigo_id as "codigoId", lateralidad, severidad,
              nota, entrada_id as "entradaId", fecha_atencion::text as "fechaAtencion",
              profesional_id as "profesionalId", actualizada_en as "actualizadaEn"
       from afecciones_vigentes
       where historia_id = $1 and afeccion_id = $2`,
      [historiaId, afeccionId],
    );
    return filas[0] ?? null;
  }

  async afeccionesDeHistoria(
    trx: Trx,
    historiaId: string,
    soloVigentes: boolean,
  ): Promise<AfeccionVigenteEntidad[]> {
    return trx.query<AfeccionVigenteEntidad>(
      `select afeccion_id as "afeccionId", seq, historia_id as "historiaId", estado,
              zona_id as "zonaId", codigo_id as "codigoId", lateralidad, severidad,
              nota, entrada_id as "entradaId", fecha_atencion::text as "fechaAtencion",
              profesional_id as "profesionalId", actualizada_en as "actualizadaEn"
       from afecciones_vigentes
       where historia_id = $1 ${soloVigentes ? "and estado = 'vigente'" : ''}
       order by seq`,
      [historiaId],
    );
  }

  // ------------------------------------------------------------- catálogos hc
  /** Resolución completa de los catálogos referenciados por una versión:
   * base de plataforma (control plane) + ítems propios del tenant, aplicando
   * los ajustes en orden ocultar/desactivar → renombrar → reordenar (RN-4B.14). */
  async resolverCatalogosDeVersion(
    trx: Trx,
    definicion: DefinicionVersion,
  ): Promise<Map<string, string[]>> {
    const nombres = new Set<string>();
    const recolectar = (opciones: unknown) => {
      if (
        opciones &&
        typeof opciones === 'object' &&
        !Array.isArray(opciones) &&
        typeof (opciones as { catalogo?: unknown }).catalogo === 'string'
      ) {
        nombres.add((opciones as { catalogo: string }).catalogo);
      }
    };
    for (const seccion of definicion.secciones) {
      for (const campo of seccion.campos) {
        recolectar(campo.opciones);
        const columnas =
          (campo.validaciones?.columnas as Record<string, unknown>[] | undefined) ?? [];
        for (const columna of columnas) recolectar(columna.opciones);
      }
    }
    const resultado = new Map<string, string[]>();
    for (const nombre of nombres) {
      const filas = await trx.query<{ codigo: string; orden_final: number }>(
        `with plataforma as (
           select i.codigo, i.orden
           from public.catalogo_hc_items i
           join public.catalogos_hc c on c.id = i.catalogo_id
           where c.codigo = $1 and i.activo = true
         ),
         propios as (
           select t.codigo, t.orden
           from catalogo_hc_items_tenant t
           where t.catalogo_codigo = $1 and t.activo = true and t.eliminado_en is null
         ),
         base as (
           select * from plataforma
           union all
           select * from propios
         ),
         ocultos as (
           select item_codigo from catalogo_hc_ajustes
           where catalogo_codigo = $1 and accion in ('ocultar','desactivar')
         ),
         reorden as (
           select item_codigo, max(orden) as orden from catalogo_hc_ajustes
           where catalogo_codigo = $1 and accion = 'reordenar'
           group by item_codigo
         )
         select b.codigo, coalesce(r.orden, b.orden) as orden_final
         from base b
         left join reorden r on r.item_codigo = b.codigo
         where b.codigo not in (select item_codigo from ocultos)
         order by orden_final`,
        [nombre],
      );
      resultado.set(
        nombre,
        filas.map((f) => f.codigo),
      );
    }
    return resultado;
  }

  // ------------------------------------------------------------------ turnos
  async turnoPorId(
    trx: Trx,
    turnoId: string,
  ): Promise<{
    id: string;
    pacienteId: string | null;
    profesionalId: string;
    estado: string;
    tipoTurnoCodigo: string | null;
  } | null> {
    const filas = await trx.query<{
      id: string;
      pacienteId: string | null;
      profesionalId: string;
      estado: string;
      tipoTurnoCodigo: string | null;
    }>(
      // Sin join a tipos de turno: no existen en el runtime de agenda (son
      // conceptuales diferidos) y RN-4.22 prohíbe copiar el tipo al encuentro.
      `select t.id, t.paciente_id as "pacienteId", t.profesional_id as "profesionalId",
              t.estado, null as "tipoTurnoCodigo"
       from turnos t
       where t.id = $1 and t.eliminado_en is null`,
      [turnoId],
    );
    return filas[0] ?? null;
  }
}
