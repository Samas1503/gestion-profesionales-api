import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { TENANT_DEMO_ID, USUARIOS_DEV } from '../../../src/modules/auth/drivers/usuarios-dev';
import {
  crearAppFormacion,
  DOC_B1,
  DOC_RECHAZADO_A1,
  DOC_PRESENTADO_A2,
  DOC_TITULO_A1,
  FORM_BASE,
  PROF_A1,
  PROF_A2,
  SCHEMA_A,
} from './entorno-formacion';

type Clave = Parameters<typeof tokenDev>[0];
type Metodo = 'post' | 'patch' | 'delete';

const FORM_DELETE_PRES = '70000000-0000-4000-8000-000000000010';
const FORM_DELETE_SEC = '70000000-0000-4000-8000-000000000011';
const FORM_REST_PRES = '70000000-0000-4000-8000-000000000012';
const FORM_REST_SEC = '70000000-0000-4000-8000-000000000013';
const FORM_FISICO = '70000000-0000-4000-8000-000000000014';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

function pedir(clave: Clave | null, metodo: Metodo, ruta: string) {
  const cliente = request(app.getHttpServer()) as unknown as Record<
    Metodo,
    (r: string) => request.Test
  >;
  const resultado = cliente[metodo](ruta);
  return clave ? resultado.set(como(clave)) : resultado;
}

async function consultarAuditoriaDominio(recursoId: string) {
  return driver.consultarComoAdministrador<{
    accion: string;
    diff: Record<string, unknown> | null;
  }>(
    `select accion, diff
     from ${SCHEMA_A}.auditoria
     where origen = 'dominio' and recurso_tipo = 'formacion' and recurso_id = $1::uuid
     order by ocurrido_en, id`,
    [recursoId],
  );
}

beforeAll(async () => {
  const prueba = await crearAppFormacion();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;

  // Filas independientes para la matriz de acceso: los DELETE y restauraciones
  // permitidos no se pisan entre presidencia y secretaria.
  // Respaldo aprobado independiente para el circuito de validación; no altera
  // el documento presentado que usan los casos de respaldo insuficiente.
  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.documentos(
       id,tenant_id,profesional_id,tipo_documento_id,estado,anio,presentado_en
     ) values (
       '50000000-0000-4000-8000-000000000020',$1,$2,$3,'aprobado',2026,now()
     )`,
    [TENANT_DEMO_ID, PROF_A1, '40000000-0000-4000-8000-000000000001'],
  );

  await driver.consultarComoAdministrador(
    `insert into ${SCHEMA_A}.formaciones(
       id,tenant_id,profesional_id,tipo,titulo,institucion,anio,horas,eliminado_en,eliminado_por,motivo_eliminacion
     ) values
       ($1,$6,$7,'curso','Curso borrable uno','Instituto Ejemplo',2024,10,null,null,null),
       ($2,$6,$7,'curso','Curso borrable dos','Instituto Ejemplo',2024,10,null,null,null),
       ($3,$6,$7,'curso','Curso restaurable uno','Instituto Ejemplo',2024,10,now(),$8,'Baja ficticia'),
       ($4,$6,$7,'curso','Curso restaurable dos','Instituto Ejemplo',2024,10,now(),$8,'Baja ficticia'),
       ($5,$6,$7,'curso','Curso físico de prueba','Instituto Ejemplo',2024,10,null,null,null)`,
    [
      FORM_DELETE_PRES,
      FORM_DELETE_SEC,
      FORM_REST_PRES,
      FORM_REST_SEC,
      FORM_FISICO,
      TENANT_DEMO_ID,
      PROF_A1,
      USUARIOS_DEV.presidencia,
    ],
  );
});

afterAll(async () => {
  await cerrar();
});

describe('matriz de acceso de formación', () => {
  const permitidos: [string, Clave][] = [
    ['presidencia', 'presidencia'],
    ['secretaria', 'secretaria'],
  ];
  const denegados: [string, Clave][] = [
    ['tesoreria', 'tesoreria'],
    ['administrador_institucion', 'administrador-institucion'],
    ['profesional', 'profesional'],
    ['paciente', 'paciente'],
  ];
  const casos = (esperadoPermitido: number): [string, Clave | null, number][] => [
    ...permitidos.map(([nombre, clave]): [string, Clave | null, number] => [
      nombre,
      clave,
      esperadoPermitido,
    ]),
    ...denegados.map(([nombre, clave]): [string, Clave | null, number] => [nombre, clave, 403]),
    ['sin token', null, 401],
  ];

  describe('POST /v1/profesionales/{profesionalId}/formacion', () => {
    it.each(casos(201))('%s', async (_nombre, clave, esperado) => {
      const res = await pedir(clave, 'post', `/v1/profesionales/${PROF_A1}/formacion`)
        .send({
          tipo: 'curso',
          titulo: 'Curso de acceso',
          institucion: 'Instituto Ejemplo',
          anio: 2024,
          horas: 8,
        })
        .expect(esperado);
      if (esperado === 201) expect(res.headers['cache-control']).toContain('no-store');
      if (esperado === 403) expect(res.body.codigo).toBe('SIN_PERMISO');
      if (esperado === 401) expect(res.body.codigo).toBe('NO_AUTENTICADO');
    });
  });

  describe('PATCH /v1/profesionales/{profesionalId}/formacion/{formacionId}', () => {
    it.each(casos(200))('%s', async (_nombre, clave, esperado) => {
      const res = await pedir(clave, 'patch', `/v1/profesionales/${PROF_A1}/formacion/${FORM_BASE}`)
        .send({ detalle: 'Detalle ficticio de acceso' })
        .expect(esperado);
      if (esperado === 200) expect(res.headers['cache-control']).toContain('no-store');
      if (esperado === 403) expect(res.body.codigo).toBe('SIN_PERMISO');
      if (esperado === 401) expect(res.body.codigo).toBe('NO_AUTENTICADO');
    });
  });

  describe('DELETE /v1/profesionales/{profesionalId}/formacion/{formacionId}', () => {
    it.each(casos(204))('%s', async (nombre, clave, esperado) => {
      const objetivo = nombre === 'presidencia' ? FORM_DELETE_PRES : FORM_DELETE_SEC;
      const res = await pedir(
        clave,
        'delete',
        `/v1/profesionales/${PROF_A1}/formacion/${objetivo}`,
      ).expect(esperado);
      if (esperado === 204) expect(res.headers['cache-control']).toContain('no-store');
      if (esperado === 403) expect(res.body.codigo).toBe('SIN_PERMISO');
      if (esperado === 401) expect(res.body.codigo).toBe('NO_AUTENTICADO');
    });
  });

  describe('POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/restaurar', () => {
    it.each(casos(200))('%s', async (nombre, clave, esperado) => {
      const objetivo = nombre === 'presidencia' ? FORM_REST_PRES : FORM_REST_SEC;
      const res = await pedir(
        clave,
        'post',
        `/v1/profesionales/${PROF_A1}/formacion/${objetivo}/restaurar`,
      ).expect(esperado);
      if (esperado === 200) expect(res.headers['cache-control']).toContain('no-store');
      if (esperado === 403) expect(res.body.codigo).toBe('SIN_PERMISO');
      if (esperado === 401) expect(res.body.codigo).toBe('NO_AUTENTICADO');
    });
  });
});

describe('formación del legajo', () => {
  it('crea un curso con documento presentado y tieneRespaldo true', async () => {
    const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'curso',
        titulo: 'Curso de ejemplo',
        institucion: 'Instituto Ejemplo',
        fecha: '2024-05-20',
        anio: 2024,
        horas: 40,
        detalle: 'Contenido ficticio',
        documentoId: DOC_TITULO_A1,
      })
      .expect(201);
    expect(res.body).toMatchObject({
      tipo: 'curso',
      titulo: 'Curso de ejemplo',
      institucion: 'Instituto Ejemplo',
      fecha: '2024-05-20',
      anio: 2024,
      horas: 40,
      detalle: 'Contenido ficticio',
      documentoId: DOC_TITULO_A1,
      tieneRespaldo: true,
    });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('rechaza horas en un diploma con 400', async () => {
    const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'diploma',
        titulo: 'Diploma de ejemplo',
        institucion: 'Instituto Ejemplo',
        anio: 2020,
        horas: 40,
      })
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('documento de otro profesional responde 422 REFERENCIA_INVALIDA', async () => {
    const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'otro',
        titulo: 'Certificación de ejemplo',
        institucion: 'Instituto Ejemplo',
        documentoId: DOC_PRESENTADO_A2,
      })
      .expect(422);
    expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
  });

  it('documento de otro tenant responde 422 REFERENCIA_INVALIDA', async () => {
    const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'otro',
        titulo: 'Certificación de ejemplo',
        institucion: 'Instituto Ejemplo',
        documentoId: DOC_B1,
      })
      .expect(422);
    expect(res.body.codigo).toBe('REFERENCIA_INVALIDA');
  });

  it('tieneRespaldo es false cuando el documento existe pero está rechazado', async () => {
    const res = await pedir('presidencia', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'curso',
        titulo: 'Curso sin respaldo presentado',
        institucion: 'Instituto Ejemplo',
        horas: 12,
        documentoId: DOC_RECHAZADO_A1,
      })
      .expect(201);
    expect(res.body.documentoId).toBe(DOC_RECHAZADO_A1);
    expect(res.body.tieneRespaldo).toBe(false);
  });

  it('edita, borra opcionales con null y audita crear/actualizar con antes y después', async () => {
    const creada = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'curso',
        titulo: 'Curso editable',
        institucion: 'Instituto Ejemplo',
        fecha: '2024-02-10',
        anio: 2024,
        horas: 20,
        detalle: 'Detalle inicial',
      })
      .expect(201);
    const id = creada.body.id as string;

    const editada = await pedir(
      'presidencia',
      'patch',
      `/v1/profesionales/${PROF_A1}/formacion/${id}`,
    )
      .send({ horas: 30, detalle: 'Detalle actualizado', documentoId: DOC_TITULO_A1 })
      .expect(200);
    expect(editada.body).toMatchObject({
      horas: 30,
      detalle: 'Detalle actualizado',
      documentoId: DOC_TITULO_A1,
      tieneRespaldo: true,
    });

    const borradaDeOpcionales = await pedir(
      'presidencia',
      'patch',
      `/v1/profesionales/${PROF_A1}/formacion/${id}`,
    )
      .send({ fecha: null, anio: null, horas: null, detalle: null, documentoId: null })
      .expect(200);
    expect(borradaDeOpcionales.body).toMatchObject({
      fecha: null,
      anio: null,
      horas: null,
      detalle: null,
      documentoId: null,
      tieneRespaldo: false,
    });

    const auditoria = await consultarAuditoriaDominio(id);
    expect(auditoria.map((x) => x.accion)).toEqual(
      expect.arrayContaining(['formacion.crear', 'formacion.actualizar']),
    );
    const edicion = auditoria.find((x) => x.accion === 'formacion.actualizar');
    expect(edicion?.diff).toBeTruthy();
    expect(JSON.stringify(edicion?.diff)).toContain('horas');
  });

  it('al convertir un curso con horas en diploma exige borrar horas en el mismo cambio', async () => {
    const creada = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'curso',
        titulo: 'Curso convertible',
        institucion: 'Instituto Ejemplo',
        horas: 15,
      })
      .expect(201);
    const ruta = `/v1/profesionales/${PROF_A1}/formacion/${creada.body.id}`;

    await pedir('secretaria', 'patch', ruta).send({ tipo: 'diploma' }).expect(400);
    const convertida = await pedir('secretaria', 'patch', ruta)
      .send({ tipo: 'diploma', horas: null })
      .expect(200);
    expect(convertida.body).toMatchObject({ tipo: 'diploma', horas: null });
  });

  it('rechaza PATCH sin cambios y un año posterior al permitido', async () => {
    await pedir('secretaria', 'patch', `/v1/profesionales/${PROF_A1}/formacion/${FORM_BASE}`)
      .send({})
      .expect(400);
    const anioInvalido = new Date().getFullYear() + 2;
    await pedir('secretaria', 'patch', `/v1/profesionales/${PROF_A1}/formacion/${FORM_BASE}`)
      .send({ anio: anioInvalido })
      .expect(400);
  });

  it('formación o profesional de otro tenant responden 404 uniforme para secretaria-b', async () => {
    const res = await pedir(
      'secretaria-b',
      'patch',
      `/v1/profesionales/${PROF_A1}/formacion/${FORM_BASE}`,
    )
      .send({ detalle: 'No debería aplicarse' })
      .expect(404);
    expect(res.body.codigo).toBe('NO_ENCONTRADO');
  });

  it('borrado lógico oculta la fila, restauración la devuelve y audita ambos eventos', async () => {
    const creada = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'curso',
        titulo: 'Curso borrable',
        institucion: 'Instituto Ejemplo',
        anio: 2024,
        horas: 10,
      })
      .expect(201);
    const id = creada.body.id as string;

    await pedir('presidencia', 'delete', `/v1/profesionales/${PROF_A1}/formacion/${id}`)
      .query({ motivo: 'Baja ficticia de prueba' })
      .expect(204);
    const eliminada = await driver.consultarComoAdministrador<{ eliminado_en: unknown }>(
      `select eliminado_en from ${SCHEMA_A}.formaciones where id = $1::uuid`,
      [id],
    );
    expect(eliminada[0]?.eliminado_en).not.toBeNull();

    const restaurada = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/restaurar`,
    ).expect(200);
    expect(restaurada.body.id).toBe(id);
    const vigente = await driver.consultarComoAdministrador<{ eliminado_en: unknown }>(
      `select eliminado_en from ${SCHEMA_A}.formaciones where id = $1::uuid`,
      [id],
    );
    expect(vigente[0]?.eliminado_en).toBeNull();

    const repetida = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/restaurar`,
    ).expect(409);
    expect(repetida.body.codigo).toBe('NO_ESTA_ELIMINADO');

    const auditoria = await consultarAuditoriaDominio(id);
    expect(auditoria.map((x) => x.accion)).toEqual(
      expect.arrayContaining(['formacion.crear', 'formacion.eliminar', 'formacion.restaurar']),
    );
  });

  it('el DELETE físico como app_user es imposible (42501)', async () => {
    await expect(
      driver.transaccion(
        {
          tenantId: TENANT_DEMO_ID,
          userId: USUARIOS_DEV.secretaria,
          roles: ['secretaria'],
          profesionalId: null,
          verEliminados: true,
        },
        (trx) =>
          trx.query(`delete from ${SCHEMA_A}.formaciones where tenant_id = $1 and id = $2`, [
            TENANT_DEMO_ID,
            FORM_FISICO,
          ]),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });
});

describe('HU-1.19 y HU-1.20: validación de formación contra su respaldo', () => {
  const DOC_APROBADO_2026 = '50000000-0000-4000-8000-000000000020';

  async function crearFormacion(documentoId?: string): Promise<string> {
    const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A1}/formacion`)
      .send({
        tipo: 'diploma',
        titulo: 'Diploma validable de ejemplo',
        institucion: 'Instituto Ejemplo',
        anio: 2025,
        ...(documentoId ? { documentoId } : {}),
      })
      .expect(201);
    return res.body.id as string;
  }

  it('sin documento o con respaldo solo presentado responde 422 RESPALDO_NO_APROBADO', async () => {
    const sinRespaldo = await crearFormacion();
    const r1 = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${sinRespaldo}/validar`,
    ).expect(422);
    expect(r1.body.codigo).toBe('RESPALDO_NO_APROBADO');

    const conPresentado = await crearFormacion(DOC_TITULO_A1);
    const r2 = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${conPresentado}/validar`,
    ).expect(422);
    expect(r2.body.codigo).toBe('RESPALDO_NO_APROBADO');
  });

  it('con respaldo aprobado valida, repetir es idempotente y audita la acción', async () => {
    const id = await crearFormacion(DOC_APROBADO_2026);
    const validada = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`,
    ).expect(200);
    expect(validada.body.estadoValidacion).toBe('validada');
    expect(validada.body.validadaEn).toBeTruthy();

    const repetida = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`,
    ).expect(200);
    expect(repetida.body.validadaEn).toBe(validada.body.validadaEn);

    const auditoria = await consultarAuditoriaDominio(id);
    expect(auditoria.map((x) => x.accion)).toContain('formacion.validar');
  });

  it('editar contenido invalida la validación y revocar exige motivo', async () => {
    const id = await crearFormacion(DOC_APROBADO_2026);
    await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`,
    ).expect(200);

    const editada = await pedir(
      'presidencia',
      'patch',
      `/v1/profesionales/${PROF_A1}/formacion/${id}`,
    )
      .send({ detalle: 'Corrección ficticia posterior' })
      .expect(200);
    expect(editada.body.estadoValidacion).toBe('pendiente');
    expect(editada.body.validadaEn).toBeNull();

    await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`,
    ).expect(200);
    await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/revocar-validacion`,
    )
      .send({})
      .expect(400);
    const revocada = await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/revocar-validacion`,
    )
      .send({ motivo: 'El respaldo no correspondía' })
      .expect(200);
    expect(revocada.body.estadoValidacion).toBe('pendiente');
    expect(revocada.body.validadaEn).toBeNull();

    const auditoria = await consultarAuditoriaDominio(id);
    expect(auditoria.map((x) => x.accion)).toContain('formacion.revocar_validacion');
    expect(JSON.stringify(auditoria)).not.toContain('El respaldo no correspondía');
  });

  it('observar el respaldo invalida automáticamente la formación validada', async () => {
    const documento = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A1,
        tipoDocumentoId: '40000000-0000-4000-8000-000000000001',
        anio: 2023,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${documento.body.id}/aprobar`)
      .set(como('secretaria'))
      .expect(200);
    const id = await crearFormacion(documento.body.id);
    await pedir(
      'secretaria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`,
    ).expect(200);

    await request(app.getHttpServer())
      .post(`/v1/documentos/${documento.body.id}/observar`)
      .set(como('secretaria'))
      .send({ motivo: 'Revisión posterior ficticia' })
      .expect(200);
    const filas = await driver.consultarComoAdministrador<{
      estado_validacion: string;
      validada_en: string | null;
    }>(`select estado_validacion, validada_en from ${SCHEMA_A}.formaciones where id = $1::uuid`, [
      id,
    ]);
    expect(filas[0]).toMatchObject({ estado_validacion: 'pendiente', validada_en: null });
  });

  it('tesoreria no valida ni revoca validación', async () => {
    const id = await crearFormacion(DOC_APROBADO_2026);
    await pedir('tesoreria', 'post', `/v1/profesionales/${PROF_A1}/formacion/${id}/validar`).expect(
      403,
    );
    await pedir(
      'tesoreria',
      'post',
      `/v1/profesionales/${PROF_A1}/formacion/${id}/revocar-validacion`,
    )
      .send({ motivo: 'No corresponde' })
      .expect(403);
  });

  it('el orden interno es especialización, diploma, curso y otro; dentro del tipo fecha descendente y nulos al final', async () => {
    const cargar = async (body: Record<string, unknown>) => {
      const res = await pedir('secretaria', 'post', `/v1/profesionales/${PROF_A2}/formacion`)
        .send(body)
        .expect(201);
      return res.body.id as string;
    };
    await cargar({
      tipo: 'curso',
      titulo: 'Curso Z',
      institucion: 'Instituto',
      fecha: '2026-01-01',
      horas: 4,
    });
    await cargar({
      tipo: 'diploma',
      titulo: 'Diploma sin fecha',
      institucion: 'Instituto',
      anio: 2026,
    });
    await cargar({
      tipo: 'especializacion',
      titulo: 'Especialización A',
      institucion: 'Instituto',
      fecha: '2020-01-01',
    });
    await cargar({
      tipo: 'diploma',
      titulo: 'Diploma reciente',
      institucion: 'Instituto',
      fecha: '2025-01-01',
    });
    await cargar({
      tipo: 'otro',
      titulo: 'Otro final',
      institucion: 'Instituto',
      fecha: '2026-01-01',
    });

    const detalle = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A2}`)
      .set(como('secretaria'))
      .expect(200);
    expect(
      detalle.body.formacion.map((f: { tipo: string; titulo: string }) => [f.tipo, f.titulo]),
    ).toEqual([
      ['especializacion', 'Especialización A'],
      ['diploma', 'Diploma reciente'],
      ['diploma', 'Diploma sin fecha'],
      ['curso', 'Curso Z'],
      ['otro', 'Otro final'],
    ]);
  });
});
