import './limites';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import {
  crearAppTurnos,
  fechaTenant,
  PROF_A1,
  PROF_A4,
  SCHEMA_A,
} from '../turnos/entorno-de-prueba';
import { TENANT_DEMO_ID, USUARIOS_DEV } from '../../../src/modules/auth/drivers/usuarios-dev';
import type { ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';

/**
 * Flujo clínico integral de la etapa 4: paciente → historia → encuentro con
 * plantilla semilla podologia-jujuy → respuestas → cierre con invariante
 * CIE-10 → evolución → afecciones → mapa 3D → consentimientos → atención
 * desde turno. Todos los datos son ficticios.
 */
let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

const auth = (clave: ClaveUsuarioDev) => ({ Authorization: `Bearer ${tokenDev(clave)}` });
const EDICION = 'OMS 2019 (ClaML en)';

async function q<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return driver.consultarComoAdministrador<T>(sql, params);
}

async function versionVigenteId(): Promise<string> {
  const filas = await q<{ id: string }>(
    `select v.id from ${SCHEMA_A}.plantilla_hc_versiones v
     join ${SCHEMA_A}.plantillas_hc p on p.id = v.plantilla_id
     where p.codigo = 'podologia-jujuy' and v.estado = 'publicada'`,
  );
  return filas[0].id;
}

async function crearPaciente(documento = '30123456'): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/v1/pacientes')
    .set(auth('profesional'))
    .send({
      documentoTipo: 'DNI',
      documentoNumero: documento,
      nombreCompleto: 'Paciente Ficticio',
      telefono: '+5493880000000',
      fechaNacimiento: '1980-05-10',
      ocupacion: 'Ocupación de prueba',
    })
    .expect(201);
  return res.body.id as string;
}

async function crearHistoria(pacienteId: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/v1/historias-clinicas')
    .set(auth('profesional'))
    .send({ pacienteId })
    .expect(201);
  return res.body.id as string;
}

function respuestasCompletas(): Record<string, unknown> {
  return {
    impresion_podologica_cie10: [
      { codigo: 'B35.1', versionCatalogo: EDICION, zona: 'PIE-ARCO', lateralidad: 'izquierdo' },
    ],
    firma_profesional: {
      firmante: 'profesional',
      trazo: {
        puntos: [
          [0, 0],
          [1, 1],
        ],
      },
    },
    ant_personales: ['hta'],
    clasificacion_diabetes: 'sin_diabetes',
    medicacion_habitual: 'Medicación de prueba',
    alergias_conocidas: 'Alergia de prueba',
    derivacion: ['dermatologia'],
  };
}

beforeAll(async () => {
  const entorno = await crearAppTurnos();
  app = entorno.app;
  driver = entorno.driver;
  cerrar = entorno.cerrar;
  // PROF_A4 (Delfina) con usuario vinculado: segundo profesional del tenant A.
  await q(
    `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
     values ($1,'dev','Usuario Ejemplo','activo') on conflict (id) do nothing`,
    [USUARIOS_DEV['multi-tenant']],
  );
  await q(
    `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion)
     values ($1,$2,'validado') on conflict (tenant_id, user_id) do nothing`,
    [TENANT_DEMO_ID, USUARIOS_DEV['multi-tenant']],
  );
  await q(
    'insert into public.membresias(tenant_id,user_id,rol) values($1,$2,$3) on conflict do nothing',
    [TENANT_DEMO_ID, USUARIOS_DEV['multi-tenant'], 'profesional'],
  );
  await q(`update ${SCHEMA_A}.profesionales set user_id = $2 where id = $1`, [
    PROF_A4,
    USUARIOS_DEV['multi-tenant'],
  ]);
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('pacientes clínicos (HU-4.1)', () => {
  it('alta + búsqueda exacta + duplicado 409 con pacienteId', async () => {
    const id = await crearPaciente('30222446');
    const busqueda = await request(app.getHttpServer())
      .get('/v1/pacientes')
      .query({ documentoTipo: 'DNI', documentoNumero: '30222446' })
      .set(auth('profesional'))
      .expect(200);
    expect(busqueda.body.datos).toHaveLength(1);
    expect(busqueda.body.datos[0].id).toBe(id);
    expect(busqueda.body.datos[0].nombreCompleto).toBe('Paciente Ficticio');

    const duplicado = await request(app.getHttpServer())
      .post('/v1/pacientes')
      .set(auth('profesional'))
      .send({ documentoTipo: 'DNI', documentoNumero: '30.222.446' })
      .expect(409);
    expect(duplicado.body.codigo).toBe('PACIENTE_EXISTENTE');
    expect(duplicado.body.pacienteId).toBe(id);
  });

  it('edición de datos básicos del paciente vinculado', async () => {
    const id = await crearPaciente('30333444');
    await crearHistoria(id);
    const res = await request(app.getHttpServer())
      .patch(`/v1/pacientes/${id}`)
      .set(auth('profesional'))
      .send({ ocupacion: 'Nueva ocupación', telefono: '+5493881111111' })
      .expect(200);
    expect(res.body.ocupacion).toBe('Nueva ocupación');
  });
});

describe('historias clínicas (HU-4.3/4.4/4.5/4.6/4.7/4.8)', () => {
  it('alta con numeroHistoria del servidor + duplicado 409', async () => {
    const pacienteId = await crearPaciente('30444555');
    const historiaId = await crearHistoria(pacienteId);
    const detalle = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('profesional'))
      .expect(200);
    expect(detalle.body.numeroHistoria).toBeGreaterThan(0);
    expect(detalle.body.paciente.documentoNumero).toBe('30444555');

    const duplicada = await request(app.getHttpServer())
      .post('/v1/historias-clinicas')
      .set(auth('profesional'))
      .send({ pacienteId })
      .expect(409);
    expect(duplicada.body.codigo).toBe('HISTORIA_EXISTENTE');
    expect(duplicada.body.historiaId).toBe(historiaId);
  });

  it('listado solo con historias propias', async () => {
    const lista = await request(app.getHttpServer())
      .get('/v1/historias-clinicas')
      .set(auth('profesional'))
      .expect(200);
    expect(lista.body.datos.length).toBeGreaterThan(0);
    for (const h of lista.body.datos) {
      expect(h.profesionalId).toBe(PROF_A1);
    }
    const ajena = await request(app.getHttpServer())
      .get('/v1/historias-clinicas')
      .set(auth('multi-tenant'))
      .expect(200);
    expect(ajena.body.datos).toHaveLength(0);
  });

  it('entradas con fichas y corrección por referencia (RN-4.6)', async () => {
    const pacienteId = await crearPaciente('30555666');
    const historiaId = await crearHistoria(pacienteId);
    const entrada = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/entradas`)
      .set(auth('profesional'))
      .send({
        nota: 'Consulta de prueba',
        fichas: [{ zona: 'PIE-TALON', detalle: 'Detalle de prueba' }],
      })
      .expect(201);
    expect(entrada.body.fichas).toHaveLength(1);

    const correccion = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/entradas`)
      .set(auth('profesional'))
      .send({ nota: 'Corrección de prueba', corrigeEntradaId: entrada.body.id })
      .expect(201);

    const detalle = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('profesional'))
      .expect(200);
    const original = detalle.body.entradas.find((e: { id: string }) => e.id === entrada.body.id);
    expect(original.nota).toBe('Consulta de prueba');
    expect(original.corregidaPor).toBe(correccion.body.id);
    expect(detalle.body.entradas).toHaveLength(2);
  });

  it('acceso: otro profesional 404, secretaría 403, sin token 401, sin legajo 403', async () => {
    const pacienteId = await crearPaciente('30666777');
    const historiaId = await crearHistoria(pacienteId);
    await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('multi-tenant'))
      .expect(404);
    const secre = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('secretaria'))
      .expect(403);
    expect(secre.body.codigo).toBe('SIN_PERMISO');
    await request(app.getHttpServer()).get(`/v1/historias-clinicas/${historiaId}`).expect(401);
    const sinLegajo = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('profesional-sin-legajo'));
    expect([403, 404]).toContain(sinLegajo.status);
  });
});

describe('encuentros y cierre transaccional (HU-4.9 a HU-4.12)', () => {
  async function crearEncuentroBorrador(historiaId: string): Promise<string> {
    const versionId = await versionVigenteId();
    const res = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/encuentros`)
      .set(auth('profesional'))
      .send({
        plantillaVersionId: versionId,
        tipo: 'evaluacion_inicial',
        motivo: 'Motivo de prueba',
      })
      .expect(201);
    return res.body.id as string;
  }

  it('cascada del cierre: incompletas → firma → cie10 → cerrado con núcleo materializado', async () => {
    const pacienteId = await crearPaciente('30777888');
    const historiaId = await crearHistoria(pacienteId);
    const encuentroId = await crearEncuentroBorrador(historiaId);

    // 1) sin respuestas → RESPUESTAS_INCOMPLETAS con punteros JSON
    const incompleto = await request(app.getHttpServer())
      .post(`/v1/encuentros/${encuentroId}/cerrar`)
      .set(auth('profesional'))
      .expect(422);
    expect(incompleto.body.codigo).toBe('RESPUESTAS_INCOMPLETAS');
    expect(JSON.stringify(incompleto.body)).toContain('impresion_podologica_cie10');

    // 2) cie10 sin firma → FIRMA_FALTANTE (la firma se valida después del esquema)
    await request(app.getHttpServer())
      .put(`/v1/encuentros/${encuentroId}/respuestas`)
      .set(auth('profesional'))
      .send({
        respuestas: {
          impresion_podologica_cie10: [{ codigo: 'B35.1', versionCatalogo: EDICION }],
        },
      })
      .expect(200);
    const sinFirma = await request(app.getHttpServer())
      .post(`/v1/encuentros/${encuentroId}/cerrar`)
      .set(auth('profesional'))
      .expect(422);
    expect(sinFirma.body.codigo).toBe('FIRMA_FALTANTE');

    // 3) firma pero diagnóstico inexistente → error de catálogo en el guardado
    const codigoMalo = await request(app.getHttpServer())
      .put(`/v1/encuentros/${encuentroId}/respuestas`)
      .set(auth('profesional'))
      .send({
        respuestas: {
          impresion_podologica_cie10: [{ codigo: 'Z99.9', versionCatalogo: EDICION }],
        },
      })
      .expect(422);
    expect(codigoMalo.body.codigo).toBe('CODIGO_NO_CATALOGADO');

    // 4) documento completo con firma embebida → cierre 200
    await request(app.getHttpServer())
      .put(`/v1/encuentros/${encuentroId}/respuestas`)
      .set(auth('profesional'))
      .send({ respuestas: respuestasCompletas() })
      .expect(200);
    const cierre = await request(app.getHttpServer())
      .post(`/v1/encuentros/${encuentroId}/cerrar`)
      .set(auth('profesional'))
      .expect(200);
    expect(cierre.body.estado).toBe('cerrado');

    // núcleo materializado: diagnóstico + antecedentes + diabetes + medicación
    const detalle = await request(app.getHttpServer())
      .get(`/v1/encuentros/${encuentroId}`)
      .set(auth('profesional'))
      .expect(200);
    expect(detalle.body.estado).toBe('cerrado');
    expect(detalle.body.nucleo.diagnosticos).toHaveLength(1);
    expect(detalle.body.nucleo.diagnosticos[0].codigo).toBe('B35.1');
    expect(detalle.body.nucleo.antecedentes.length).toBeGreaterThanOrEqual(2);
    const diabetes = detalle.body.nucleo.antecedentes.find(
      (a: { item_codigo: string }) => a.item_codigo === 'sin_diabetes',
    );
    expect(diabetes).toBeDefined();
    expect(detalle.body.nucleo.medicaciones).toHaveLength(1);
    expect(detalle.body.nucleo.alergias).toHaveLength(1);
    expect(detalle.body.nucleo.derivaciones).toHaveLength(1);
    expect(
      detalle.body.firmas.some((f: { firmante: string }) => f.firmante === 'profesional'),
    ).toBe(true);

    // 5) edición posterior al cierre → 409 ENCUENTRO_CERRADO
    const editar = await request(app.getHttpServer())
      .put(`/v1/encuentros/${encuentroId}/respuestas`)
      .set(auth('profesional'))
      .send({ respuestas: respuestasCompletas() })
      .expect(409);
    expect(editar.body.codigo).toBe('ENCUENTRO_CERRADO');

    // 6) evolución sobre el encuentro cerrado
    const evolucion = await request(app.getHttpServer())
      .post(`/v1/encuentros/${encuentroId}/evoluciones`)
      .set(auth('profesional'))
      .send({ nota: 'Evolución de prueba' })
      .expect(201);
    expect(evolucion.body.id).toBeDefined();
  });

  it('evolución en borrador → 409 ENCUENTRO_BORRADOR', async () => {
    const pacienteId = await crearPaciente('30888999');
    const historiaId = await crearHistoria(pacienteId);
    const encuentroId = await crearEncuentroBorrador(historiaId);
    const res = await request(app.getHttpServer())
      .post(`/v1/encuentros/${encuentroId}/evoluciones`)
      .set(auth('profesional'))
      .send({ nota: 'prematura' })
      .expect(409);
    expect(res.body.codigo).toBe('ENCUENTRO_BORRADOR');
  });

  it('plantilla no vigente → 422 PLANTILLA_NO_VIGENTE', async () => {
    const pacienteId = await crearPaciente('30999000');
    const historiaId = await crearHistoria(pacienteId);
    const res = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/encuentros`)
      .set(auth('profesional'))
      .send({
        plantillaVersionId: randomUUID(),
        tipo: 'control',
        motivo: 'x',
      })
      .expect(422);
    expect(res.body.codigo).toBe('PLANTILLA_NO_VIGENTE');
  });
});

describe('afecciones y mapa 3D (anexo A)', () => {
  it('alta → actualización → resolución con linaje append-only y marcas consolidadas', async () => {
    const pacienteId = await crearPaciente('31000111');
    const historiaId = await crearHistoria(pacienteId);
    // sin Idempotency-Key → 428 (RN-4A.12)
    await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones`)
      .set(auth('profesional'))
      .send({
        codigo: 'B35.1',
        versionCatalogo: EDICION,
        zona: 'PIE-UNA-1',
        lateralidad: 'derecho',
        fechaAtencion: fechaTenant(0),
      })
      .expect(428);

    const alta = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({
        codigo: 'B35.1',
        versionCatalogo: EDICION,
        zona: 'PIE-UNA-1',
        lateralidad: 'derecho',
        severidad: 'leve',
        nota: 'Afección de prueba',
        fechaAtencion: fechaTenant(0),
      })
      .expect(201);
    const afeccionId = alta.body.afeccionId as string;
    expect(alta.body.seq).toBeGreaterThan(0);
    // B35.1 en zona ungueal: sin advertencia de zona inusual (RN-4A.8)
    expect(alta.body.advertencias ?? []).toHaveLength(0);

    // RN-4A.8: el mismo código en una zona no ungueal advierte sin bloquear
    const inusual = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({
        codigo: 'B35.1',
        versionCatalogo: EDICION,
        zona: 'PIE-ARCO',
        lateralidad: 'derecho',
        fechaAtencion: fechaTenant(0),
      })
      .expect(201);
    expect(inusual.body.advertencias).toEqual([{ codigo: 'ZONA_INUSUAL' }]);

    const actualizada = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones/${afeccionId}/eventos`)
      .set(auth('profesional'))
      .send({ tipo: 'actualizar', motivo: 'empeora', severidad: 'moderada' })
      .expect(201);
    expect(actualizada.body.seq).toBeGreaterThan(alta.body.seq);

    // mapa 3d: marca vigente con datos mínimos de render
    const marcas = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/mapa-3d/marcas`)
      .set(auth('profesional'))
      .expect(200);
    const marca = marcas.body.datos.find(
      (m: { origenId?: string; origen?: string }) =>
        m.origen === 'afeccion' && m.origenId === afeccionId,
    );
    expect(marca).toBeDefined();
    expect(marca.zonaCodigo).toBe('PIE-UNA-1');
    expect(marca.severidad).toBe('moderada');
    expect(marca.sistema).toBe('CIE-10');
    expect(marca.codigo).toBeDefined();
    expect(marca.registradoEn).toBeDefined();
    expect(marca.nota).toBeUndefined();

    // resolver y verificar que sale del mapa
    await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones/${afeccionId}/eventos`)
      .set(auth('profesional'))
      .send({ tipo: 'resolver' })
      .expect(201);
    const marcasDespues = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/mapa-3d/marcas`)
      .set(auth('profesional'))
      .expect(200);
    expect(
      marcasDespues.body.datos.find(
        (m: { origenId?: string; origen?: string }) =>
          m.origen === 'afeccion' && m.origenId === afeccionId,
      ),
    ).toBeUndefined();

    // segunda actualización sobre resuelta → 409 AFECCION_NO_VIGENTE (anexo A §10)
    const tardia = await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/afecciones/${afeccionId}/eventos`)
      .set(auth('profesional'))
      .send({ tipo: 'actualizar', motivo: 'tarde' })
      .expect(409);
    expect(tardia.body.codigo).toBe('AFECCION_NO_VIGENTE');

    // detalle con historial de eventos del linaje (anexo A §8 getAfeccion)
    const detalle = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/afecciones/${afeccionId}`)
      .set(auth('profesional'))
      .expect(200);
    expect(detalle.body.estado).toBe('resuelta');
    expect(detalle.body.zona).toBe('PIE-UNA-1');
    expect(detalle.body.eventos.map((e: { tipo: string }) => e.tipo)).toEqual([
      'registrada',
      'actualizada',
      'resuelta',
    ]);
    // afección ajena o inexistente: 404 uniforme
    await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/afecciones/${randomUUID()}`)
      .set(auth('profesional'))
      .expect(404);

    // resumen: solo vigentes — queda la de PIE-ARCO (inusual, nunca resuelta)
    const resumen = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/afecciones/resumen`)
      .set(auth('profesional'))
      .expect(200);
    expect(resumen.body.seqActual).toBeGreaterThan(0);
    expect(resumen.body.porCodigo).toEqual([
      { codigo: 'B35.1', lateralidad: 'derecho', vigentes: 1 },
    ]);
    expect(resumen.body.porGrupo).toEqual([{ grupo: 'micotica', vigentes: 1 }]);

    // filtros de la lista (RN-4A/anexo A): zona, lateralidad, grupo, estado
    const lista = await request(app.getHttpServer())
      .get(
        `/v1/historias-clinicas/${historiaId}/afecciones?zona=PIE-ARCO&lateralidad=derecho&grupo=micotica`,
      )
      .set(auth('profesional'))
      .expect(200);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0].zona).toBe('PIE-ARCO');
    const sinCoincidencia = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/afecciones?zona=PIE-UNA-1&estado=vigente`)
      .set(auth('profesional'))
      .expect(200);
    expect(sinCoincidencia.body).toHaveLength(0);
    // delta por seq: desde la seq del alta no incluye el evento registrada
    const delta = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/afecciones?desde=${alta.body.seq}`)
      .set(auth('profesional'))
      .expect(200);
    expect(delta.body.every((f: { seq: number }) => f.seq > alta.body.seq)).toBe(true);

    // RN-4A.20: encuentroId ajeno a la historia en el mapa → 422 REFERENCIA_INVALIDA
    await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/mapa-3d/marcas?encuentroId=${randomUUID()}`)
      .set(auth('profesional'))
      .expect(422);
    // RN-4A.19: el diagnóstico sin zona sale con zonaCodigo/lateralidad null, nunca inferidos
    const mapaCompleto = await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}/mapa-3d/marcas`)
      .set(auth('profesional'))
      .expect(200);
    expect(mapaCompleto.body.datos.length).toBeGreaterThan(0);
    expect(
      mapaCompleto.body.datos.every(
        (m: { nota?: unknown; sistema?: string }) => m.nota === undefined && m.sistema === 'CIE-10',
      ),
    ).toBe(true);
  });
});

describe('consentimientos (HU-4.13/4.14)', () => {
  it('registro con firma embebida y revocación con motivo', async () => {
    const pacienteId = await crearPaciente('31111222');
    // HU-4.13: el consentimiento se registra sobre un paciente propio; el alta
    // clínica por sí sola no vincula, así que se abre la historia primero.
    await crearHistoria(pacienteId);
    const vigente = await request(app.getHttpServer())
      .get('/v1/consentimiento-plantillas/vigente')
      .set(auth('profesional'))
      .expect(200);
    const alta = await request(app.getHttpServer())
      .post(`/v1/pacientes/${pacienteId}/consentimientos`)
      .set(auth('profesional'))
      .send({
        plantillaVersionId: vigente.body.versionId,
        procedimientos: ['curacion'],
        autorizaFotos: true,
        firma: { firmante: 'paciente', trazo: { puntos: [[0, 0]] } },
      })
      .expect(201);
    expect(alta.body.estado).toBe('vigente');

    const revocado = await request(app.getHttpServer())
      .post(`/v1/consentimientos/${alta.body.id}/revocar`)
      .set(auth('profesional'))
      .send({ motivo: 'revocación de prueba' })
      .expect(200);
    expect(revocado.body.estado).toBe('revocado');

    const doble = await request(app.getHttpServer())
      .post(`/v1/consentimientos/${alta.body.id}/revocar`)
      .set(auth('profesional'))
      .send({ motivo: 'otra vez' })
      .expect(409);
    expect(doble.body.codigo).toBe('CONFLICTO');
  });
});

describe('atención desde turno (RN-4.22/HU-4.18/HU-4.19)', () => {
  async function crearTurno(pacienteDocumento: string, estado = 'nuevo'): Promise<string> {
    // paciente mínimo de la reserva + turno propio de PROF_A1 en el estado pedido
    const idPaciente = randomUUID();
    await q(
      `insert into ${SCHEMA_A}.pacientes(id, tenant_id, documento_tipo, documento_numero, nombre_completo)
       values ($1, $2, 'DNI', $3, 'Paciente Turno Ficticio')`,
      [idPaciente, TENANT_DEMO_ID, pacienteDocumento],
    );
    const idTurno = randomUUID();
    // franja única por documento para no violar ocupaciones_sin_superposicion
    // con otros turnos del mismo profesional dentro de la suite compartida
    const dias = 30 + (parseInt(pacienteDocumento.slice(-3), 10) % 300);
    await q(
      `insert into ${SCHEMA_A}.turnos(id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
       values ($1, $2, $3, $4, now() + ($6 || ' days')::interval, now() + ($6 || ' days')::interval + interval '30 minutes', $5, 'web')`,
      [idTurno, TENANT_DEMO_ID, PROF_A1, idPaciente, estado, String(dias)],
    );
    return idTurno;
  }

  beforeAll(async () => {
    // RN-4B.27: la autoresolución exige coincidencia normalizada exacta; el
    // legajo de Ana declara la especialidad de la plantilla de la instancia.
    await q(
      `update ${SCHEMA_A}.profesionales set especialidades = array['podologia'] where id = $1`,
      [PROF_A1],
    );
  });

  it('HU-4.18: primera atención crea historia+encuentro, idempotencia y repetición 200', async () => {
    const turnoId = await crearTurno('32000111');
    const clave = randomUUID();
    const primero = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', clave)
      .send({ motivo: 'Consulta de prueba', tiempoEvolucion: '2 semanas de prueba' })
      .expect(201);
    expect(primero.body.historiaCreada).toBe(true);
    expect(primero.body.encuentroCreado).toBe(true);
    expect(primero.body.encuentro.tipo).toBe('evaluacion_inicial');
    expect(primero.body.encuentro.estado).toBe('borrador');
    expect(primero.body.numeroHistoria).toBeGreaterThan(0);

    // misma clave: la respuesta almacenada se devuelve sin reejecutar
    const mismaClave = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', clave)
      .send({ motivo: 'Consulta de prueba', tiempoEvolucion: '2 semanas de prueba' });
    expect(mismaClave.body.encuentroId).toBe(primero.body.encuentroId);

    // otra clave sobre el mismo turno: 200 sin duplicar nada
    const repetido = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'Otro motivo que no se aplica' })
      .expect(200);
    expect(repetido.body.encuentroId).toBe(primero.body.encuentroId);
    expect(repetido.body.historiaId).toBe(primero.body.historiaId);
    expect(repetido.body.historiaCreada).toBe(false);
    expect(repetido.body.encuentroCreado).toBe(false);

    // sin Idempotency-Key → 428
    await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .send({ motivo: 'x' })
      .expect(428);

    // sin motivo → 400
    await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({})
      .expect(400);

    // agenda no expone el vínculo clínico (RN-4.25)
    const turnoResp = await q<{ estado: string }>(
      `select estado from ${SCHEMA_A}.turnos where id = $1`,
      [turnoId],
    );
    expect(turnoResp[0].estado).toBe('nuevo');

    // la cancelación posterior no esconde la atención creada: repetición 200
    await q(`update ${SCHEMA_A}.turnos set estado = 'cancelado' where id = $1`, [turnoId]);
    const trasCancelar = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'repetición tras cancelación' })
      .expect(200);
    expect(trasCancelar.body.encuentroId).toBe(primero.body.encuentroId);
  });

  it('HU-4.19: segundo turno de la misma paciente suma encuentro control a la historia', async () => {
    const documento = '32000222';
    const primerTurno = await crearTurno(documento);
    const primera = await request(app.getHttpServer())
      .post(`/v1/turnos/${primerTurno}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'Primera consulta de prueba' })
      .expect(201);

    // segundo turno del mismo paciente: se reutiliza por documento en la reserva,
    // acá se crea otro turno del mismo paciente directamente
    const paciente = await q<{ id: string }>(
      `select id from ${SCHEMA_A}.pacientes where documento_numero = $1`,
      [documento],
    );
    const segundoTurno = randomUUID();
    await q(
      `insert into ${SCHEMA_A}.turnos(id, tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen)
       values ($1, $2, $3, $4, now() + interval '70 days', now() + interval '70 days 30 minutes', 'confirmado', 'web')`,
      [segundoTurno, TENANT_DEMO_ID, PROF_A1, paciente[0].id],
    );
    const segunda = await request(app.getHttpServer())
      .post(`/v1/turnos/${segundoTurno}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'Control de prueba' })
      .expect(201);
    expect(segunda.body.historiaCreada).toBe(false);
    expect(segunda.body.encuentroCreado).toBe(true);
    expect(segunda.body.historiaId).toBe(primera.body.historiaId);
    expect(segunda.body.encuentroId).not.toBe(primera.body.encuentroId);
    expect(segunda.body.encuentro.tipo).toBe('control');
  });

  it('turno cancelado sin encuentro → 422 TURNO_NO_ATENDIBLE sin crear filas', async () => {
    const turnoId = await crearTurno('32000333', 'cancelado');
    const res = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'no debería crearse' })
      .expect(422);
    expect(res.body.codigo).toBe('TURNO_NO_ATENDIBLE');
    const encuentros = await q<{ total: number }>(
      `select count(*)::int as total from ${SCHEMA_A}.encuentros where turno_id = $1`,
      [turnoId],
    );
    expect(encuentros[0].total).toBe(0);
  });

  it('turno ajeno → 404 uniforme; sin autoresolución posible → 422 PLANTILLA_NO_VIGENTE', async () => {
    const turnoId = await crearTurno('32000444');
    await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('multi-tenant'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'ajeno' })
      .expect(404);
    // con plantillaVersionId explícita inválida → 422
    const invalida = await request(app.getHttpServer())
      .post(`/v1/turnos/${turnoId}/atencion`)
      .set(auth('profesional'))
      .set('Idempotency-Key', randomUUID())
      .send({ motivo: 'consulta', plantillaVersionId: randomUUID() })
      .expect(422);
    expect(invalida.body.codigo).toBe('PLANTILLA_NO_VIGENTE');
  });
});

describe('catálogos y plantillas', () => {
  it('catálogos globales: versiones/códigos/zonas', async () => {
    const versiones = await request(app.getHttpServer())
      .get('/v1/catalogos/versiones')
      .set(auth('profesional'))
      .expect(200);
    expect(versiones.body.length).toBeGreaterThan(0);
    const codigos = await request(app.getHttpServer())
      .get('/v1/catalogos/codigos')
      .query({ q: 'B35' })
      .set(auth('profesional'))
      .expect(200);
    expect(codigos.body.some((c: { codigo: string }) => c.codigo === 'B35.1')).toBe(true);
    const zonas = await request(app.getHttpServer())
      .get('/v1/catalogos/zonas')
      .set(auth('profesional'))
      .expect(200);
    expect(zonas.body.some((z: { codigo: string }) => z.codigo === 'PIE-ARCO')).toBe(true);
  });

  it('catálogo HC resuelto: clasificacion_diabetes y antecedentes', async () => {
    const diabetes = await request(app.getHttpServer())
      .get('/v1/catalogos-hc/clasificacion_diabetes')
      .set(auth('profesional'))
      .expect(200);
    expect(diabetes.body.map((i: { codigo: string }) => i.codigo)).toEqual([
      'sin_diabetes',
      'diabetes_insulinodependiente',
      'diabetes_no_insulinodependiente',
      'diabetes_no_informado',
    ]);
    const antecedentes = await request(app.getHttpServer())
      .get('/v1/catalogos-hc/antecedentes')
      .set(auth('profesional'))
      .expect(200);
    expect(antecedentes.body.some((i: { codigo: string }) => i.codigo === 'hta')).toBe(true);
  });

  it('plantilla vigente podologia-jujuy con esquema efectivo', async () => {
    const plantillas = await request(app.getHttpServer())
      .get('/v1/plantillas-hc')
      .set(auth('profesional'))
      .expect(200);
    const semilla = plantillas.body.find((p: { codigo: string }) => p.codigo === 'podologia-jujuy');
    expect(semilla).toBeDefined();
    const vigente = await request(app.getHttpServer())
      .get(`/v1/plantillas-hc/${semilla.id}/vigente`)
      .set(auth('profesional'))
      .expect(200);
    expect(vigente.body.version.estado).toBe('publicada');
    expect(vigente.body.esquemaEfectivo.required).toContain('impresion_podologica_cie10');
    expect(vigente.body.definicion.secciones.length).toBeGreaterThan(10);
  });
});

describe('administración de plantillas y catálogos (anexo B)', () => {
  const authAdmin = () => ({ Authorization: `Bearer ${tokenDev('administrador-institucion')}` });

  it('flujo completo: crear → PUT bulk → PLANTILLA_SIN_CIE10 → publicar → vigente → retirar', async () => {
    // crear plantilla de especialidad distinta para no interferir con la semilla
    const creada = await request(app.getHttpServer())
      .post('/v1/plantillas-hc')
      .set(authAdmin())
      .send({
        codigo: 'plantilla-de-prueba',
        nombre: 'Plantilla de prueba',
        especialidad: 'testing',
      })
      .expect(201);
    const versionId = creada.body.versionBorrador.id as string;

    // PUT bulk de la definición sin campo cie10 → publicación rechazada
    await request(app.getHttpServer())
      .put(`/v1/plantillas-hc/versiones/${versionId}`)
      .set(authAdmin())
      .send({
        secciones: [
          {
            codigo: 'motivo',
            titulo: 'Motivo',
            campos: [{ codigo: 'nota', etiqueta: 'Nota', tipo: 'texto_largo', obligatorio: false }],
          },
        ],
      })
      .expect(200);
    const sinCie = await request(app.getHttpServer())
      .post(`/v1/plantillas-hc/versiones/${versionId}/publicar`)
      .set(authAdmin())
      .expect(422);
    expect(sinCie.body.codigo).toBe('PLANTILLA_SIN_CIE10');

    // PUT bulk con campo cie10 → publicación exitosa
    await request(app.getHttpServer())
      .put(`/v1/plantillas-hc/versiones/${versionId}`)
      .set(authAdmin())
      .send({
        secciones: [
          {
            codigo: 'diagnostico',
            titulo: 'Diagnóstico',
            campos: [
              {
                codigo: 'impresion',
                etiqueta: 'Impresión diagnóstica',
                tipo: 'cie10',
                obligatorio: true,
                nucleoDestino: 'hc_diagnosticos',
              },
            ],
          },
        ],
      })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/v1/plantillas-hc/versiones/${versionId}/publicar`)
      .set(authAdmin())
      .expect(200);

    // resolución por especialidad: exactamente una candidata de 'testing'
    const vigente = await request(app.getHttpServer())
      .get('/v1/plantillas-hc/vigente?especialidad=testing')
      .set(authAdmin())
      .expect(200);
    expect(vigente.body.version.id).toBe(versionId);

    // especialidad sin candidatas → 422
    await request(app.getHttpServer())
      .get('/v1/plantillas-hc/vigente?especialidad=inexistente')
      .set(authAdmin())
      .expect(422);

    // la versión publicada es inmutable
    await request(app.getHttpServer())
      .put(`/v1/plantillas-hc/versiones/${versionId}`)
      .set(authAdmin())
      .send({ secciones: [] })
      .expect(409);

    // retirar
    await request(app.getHttpServer())
      .post(`/v1/plantillas-hc/versiones/${versionId}/retirar`)
      .set(authAdmin())
      .expect(200);
    await request(app.getHttpServer())
      .get('/v1/plantillas-hc/vigente?especialidad=testing')
      .set(authAdmin())
      .expect(422);

    // profesional no administra plantillas
    await request(app.getHttpServer())
      .post('/v1/plantillas-hc')
      .set(auth('profesional'))
      .send({ codigo: 'no-autorizada', nombre: 'x', especialidad: 'testing' })
      .expect(403);
  });

  it('ajustes e ítems de catálogo: resolución tenant y CATALOGO_CERRADO', async () => {
    // ítem propio del tenant en catálogo abierto
    await request(app.getHttpServer())
      .post('/v1/catalogos-hc/antecedentes/items')
      .set(authAdmin())
      .send({ codigo: 'item_de_prueba', etiqueta: 'Ítem de prueba', orden: 900 })
      .expect(201);

    // renombrar un ítem base y verificar la resolución
    const ajustado = await request(app.getHttpServer())
      .put('/v1/catalogos-hc/antecedentes/ajustes')
      .set(authAdmin())
      .send({
        ajustes: [{ itemCodigo: 'hta', accion: 'renombrar', etiqueta: 'HTA de prueba' }],
      })
      .expect(200);
    const item = (ajustado.body as { codigo: string; etiqueta: string }[]).find(
      (i) => i.codigo === 'hta',
    );
    expect(item?.etiqueta).toBe('HTA de prueba');

    // código reservado de diabetes rechazado como ítem propio
    const reservado = await request(app.getHttpServer())
      .post('/v1/catalogos-hc/antecedentes/items')
      .set(authAdmin())
      .send({ codigo: 'sin_diabetes', etiqueta: 'x' })
      .expect(400);
    expect(reservado.body.codigo).toBe('SOLICITUD_INVALIDA');

    // el catálogo cerrado de diabetes nunca se ajusta (RN-4B.29)
    const cerrado = await request(app.getHttpServer())
      .put('/v1/catalogos-hc/clasificacion_diabetes/ajustes')
      .set(authAdmin())
      .send({ ajustes: [{ itemCodigo: 'sin_diabetes', accion: 'ocultar' }] })
      .expect(422);
    expect(cerrado.body.codigo).toBe('CATALOGO_CERRADO');

    // profesional no ajusta catálogos
    await request(app.getHttpServer())
      .put('/v1/catalogos-hc/antecedentes/ajustes')
      .set(auth('profesional'))
      .send({ ajustes: [{ itemCodigo: 'hta', accion: 'ocultar' }] })
      .expect(403);
  });
});

describe('auditoría sin contenido clínico (RN-0.x / orden §3)', () => {
  it('las filas de auditoría clínica no contienen notas, diagnósticos ni respuestas', async () => {
    const pacienteId = await crearPaciente('31999888');
    const historiaId = await crearHistoria(pacienteId);
    const NOTA = 'Nota clínica secreta de prueba XYZZY';
    await request(app.getHttpServer())
      .post(`/v1/historias-clinicas/${historiaId}/entradas`)
      .set(auth('profesional'))
      .send({ nota: NOTA })
      .expect(201);
    await request(app.getHttpServer())
      .get(`/v1/historias-clinicas/${historiaId}`)
      .set(auth('profesional'))
      .expect(200);

    const filas = await q<{ accion: string; detalle: unknown; diff: unknown }>(
      `select accion, detalle, diff from ${SCHEMA_A}.auditoria
       where accion like 'historia.%' or accion like 'afeccion.%' or accion like 'consentimiento.%'
          or accion like 'turno.iniciar_atencion'`,
    );
    expect(filas.length).toBeGreaterThan(0);
    const serializado = JSON.stringify(filas);
    expect(serializado).not.toContain('XYZZY');
    expect(serializado).not.toContain(NOTA);
    for (const fila of filas) {
      expect(fila.detalle ?? {}).toEqual({});
    }
  });
});
