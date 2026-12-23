import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import { TENANT_DEMO_ID } from '../../../src/modules/auth/drivers/usuarios-dev';
import {
  contarCredenciales,
  contarVigentes,
  crearAppCredenciales,
  PROF_A1,
  PROF_A2,
  PROF_A3,
  PROF_B1,
  revocadaEnDe,
  SCHEMA_A,
  TOKEN_A3,
} from './helpers-credenciales';

type Clave = Parameters<typeof tokenDev>[0];

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

/** Token opaco del sufijo de una urlVerificacion armada por el servidor. */
function tokenDeUrl(url: string): string {
  return url.split('/').pop() as string;
}

beforeAll(async () => {
  const prueba = await crearAppCredenciales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

const CLAVES_CREDENCIAL = [
  'id',
  'nombreCompleto',
  'matricula',
  'emitidaEn',
  'urlVerificacion',
  'fotoUrl',
];

describe('HU-1.13 y HU-1.7: datos de impresión y emisión', () => {
  it('GET credencial devuelve las claves exactas y la URL con token de 43 caracteres', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A1}/credencial`)
      .set(como('secretaria'))
      .expect(200);
    expect(Object.keys(res.body).sort()).toEqual(CLAVES_CREDENCIAL.sort());
    expect(res.body.nombreCompleto).toBe('Ana Ejemplo');
    expect(res.body.matricula).toBe('MP-0001');
    expect(res.body.urlVerificacion).toMatch(/^http:\/\/localhost:3000\/verificar\//);
    const token = tokenDeUrl(res.body.urlVerificacion);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // D23: fotoUrl sale de profesionales.foto_url.
    expect(res.body.fotoUrl).toBe('http://localhost:3000/fotos/ana-ejemplo.jpg');
    // Nunca expone datos de más.
    for (const prohibida of [
      'documento',
      'dni',
      'vencimiento',
      'estadoHabilitacion',
      'habilitado',
      'token',
    ])
      expect(res.body).not.toHaveProperty(prohibida);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sin credencial vigente responde 404', async () => {
    await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .expect(404);
  });

  it('emitir crea la credencial con token aleatorio de 43 caracteres y revoca la anterior en la misma transacción', async () => {
    const primera = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .expect(201);
    expect(Object.keys(primera.body).sort()).toEqual(CLAVES_CREDENCIAL.sort());
    const token1 = tokenDeUrl(primera.body.urlVerificacion);
    expect(token1).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const segunda = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .expect(201);
    const token2 = tokenDeUrl(segunda.body.urlVerificacion);
    expect(token2).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token2).not.toBe(token1);

    // Una sola vigente y la anterior con revocada_en no nulo (RN-1.5).
    expect(await contarVigentes(driver, PROF_A2)).toBe(1);
    expect(await revocadaEnDe(driver, primera.body.id)).not.toBeNull();
  });

  it('reintento con la misma Idempotency-Key no crea otra credencial', async () => {
    const clave = randomUUID();
    const antes = await contarCredenciales(driver, PROF_A2);
    const primera = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .set('Idempotency-Key', clave)
      .expect(201);
    const replay = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .set('Idempotency-Key', clave)
      .expect(201);
    expect(replay.body).toEqual(primera.body);
    expect(await contarCredenciales(driver, PROF_A2)).toBe(antes + 1);
    expect(await contarVigentes(driver, PROF_A2)).toBe(1);
  });

  it('revocar deja sin vigente y una segunda revocación da 404', async () => {
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
      .set(como('presidencia'))
      .expect(204);
    expect(await contarVigentes(driver, PROF_A1)).toBe(0);
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
      .set(como('presidencia'))
      .expect(404);
    // Se reemite para no romper los casos que dependen de la vigente de PROF_A1.
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial`)
      .set(como('secretaria'))
      .expect(201);
  });

  it('sin urlVerificacionBase configurada responde 422 CONFIGURACION_INCOMPLETA', async () => {
    // PROF_B1 tiene credencial vigente pero el tenant demo-b no configuró la base.
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_B1}/credencial`)
      .set(como('secretaria-b'))
      .expect(422);
    expect(res.body.codigo).toBe('CONFIGURACION_INCOMPLETA');
    const emision = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_B1}/credencial`)
      .set(como('secretaria-b'))
      .expect(422);
    expect(emision.body.codigo).toBe('CONFIGURACION_INCOMPLETA');
  });
});

describe('HU-1.15: credencial propia', () => {
  it('el profesional ve su credencial con su matrícula', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo/credencial')
      .set(como('profesional'))
      .expect(200);
    expect(res.body.matricula).toBe('MP-0001');
    expect(Object.keys(res.body).sort()).toEqual(CLAVES_CREDENCIAL.sort());
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('profesional sin legajo vinculado recibe 403 PROFESIONAL_NO_VINCULADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/profesionales/yo/credencial')
      .set(como('profesional-sin-legajo'))
      .expect(403);
    expect(res.body.codigo).toBe('PROFESIONAL_NO_VINCULADO');
  });

  it('el profesional no puede ver la credencial de otro legajo (alcance propio)', async () => {
    await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A3}/credencial`)
      .set(como('profesional'))
      .expect(403);
  });
});

describe('HU-1.8 y HU-1.9: verificación pública', () => {
  it('token vigente devuelve exactamente las cuatro claves públicas y los headers', async () => {
    // Emisión fresca para conocer un token vigente de una habilitada.
    const emision = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial`)
      .set(como('secretaria'))
      .expect(201);
    const token = tokenDeUrl(emision.body.urlVerificacion);

    const res = await request(app.getHttpServer()).get(`/v1/verificacion/${token}`).expect(200);
    expect(Object.keys(res.body).sort()).toEqual(
      ['habilitado', 'matricula', 'nombreCompleto', 'tenantNombre'].sort(),
    );
    expect(res.body).toEqual({
      nombreCompleto: 'Ana Ejemplo',
      matricula: 'MP-0001',
      habilitado: true,
      tenantNombre: 'Colegio Demo',
    });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('credencial vigente de no habilitada verifica con habilitado: false', async () => {
    const res = await request(app.getHttpServer()).get(`/v1/verificacion/${TOKEN_A3}`).expect(200);
    expect(res.body.habilitado).toBe(false);
    expect(res.body.matricula).toBe('MP-0003');
  });

  it('formato inválido, desconocido y revocado responden el mismo 404', async () => {
    // Revocado: se emite y se revoca una credencial de PROF_A2.
    const emision = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial`)
      .set(como('secretaria'))
      .expect(201);
    const tokenRevocado = tokenDeUrl(emision.body.urlVerificacion);
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A2}/credencial/revocar`)
      .set(como('secretaria'))
      .expect(204);

    const casos = [
      'token-corto', // formato inválido: no llega a la base
      'x'.repeat(43), // formato válido pero desconocido
      tokenRevocado, // válido y conocido pero revocado
    ];
    const cuerpos: Record<string, unknown>[] = [];
    for (const token of casos) {
      const res = await request(app.getHttpServer()).get(`/v1/verificacion/${token}`).expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
      cuerpos.push(res.body);
    }
    // Cuerpo uniforme: mismas claves y mismos valores salvo requestId e
    // instance (la plantilla de la URL del propio llamado, que no filtra nada).
    const comparable = (c: Record<string, unknown>) => {
      const copia = { ...c };
      delete copia.requestId;
      delete copia.instance;
      return copia;
    };
    expect(comparable(cuerpos[0])).toEqual(comparable(cuerpos[1]));
    expect(comparable(cuerpos[1])).toEqual(comparable(cuerpos[2]));
    // La respuesta nunca incluye datos del legajo para un token inválido.
    for (const cuerpo of cuerpos) {
      expect(cuerpo).not.toHaveProperty('nombreCompleto');
      expect(cuerpo).not.toHaveProperty('matricula');
    }
  });

  it('un tenant suspendido también responde el mismo 404 uniforme', async () => {
    const desconocido = await request(app.getHttpServer())
      .get(`/v1/verificacion/${'x'.repeat(43)}`)
      .expect(404);
    await driver.ejecutarComoAdministrador(
      `update public.tenants set estado_provisionamiento='suspendido' where id='${TENANT_DEMO_ID}'`,
    );
    try {
      const suspendido = await request(app.getHttpServer())
        .get(`/v1/verificacion/${TOKEN_A3}`)
        .expect(404);
      const comparable = (c: Record<string, unknown>) => {
        const copia = { ...c };
        delete copia.requestId;
        delete copia.instance;
        return copia;
      };
      expect(comparable(suspendido.body)).toEqual(comparable(desconocido.body));
      expect(suspendido.body).not.toHaveProperty('nombreCompleto');
      expect(suspendido.body).not.toHaveProperty('matricula');
    } finally {
      await driver.ejecutarComoAdministrador(
        `update public.tenants set estado_provisionamiento='activo' where id='${TENANT_DEMO_ID}'`,
      );
    }
  });

  it('la verificación no exige sesión', async () => {
    const res = await request(app.getHttpServer()).get(`/v1/verificacion/${TOKEN_A3}`);
    expect(res.status).toBe(200);
  });
});

describe('matriz de acceso del módulo credenciales', () => {
  describe('GET /v1/profesionales/{profesionalId}/credencial', () => {
    it.each(['presidencia', 'secretaria'] as const)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como(rol))
        .expect(200);
    });
    it.each(['tesoreria', 'paciente'] as const)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como(rol))
        .expect(403);
    });
    it('administrador-institucion ya pasó el permiso pero hoy la RLS devuelve 404 (pendiente migración)', async () => {
      // credencial.leer quedó concedido a administrador_institucion para la
      // galería. Las políticas tenant actuales no incluyen ese rol en
      // profesionales/credenciales; la migración correctiva es pedido al
      // integrador y este caso deja visible el comportamiento transitorio.
      await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como('administrador-institucion'))
        .expect(404);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get(`/v1/profesionales/${PROF_A1}/credencial`).expect(401);
    });
  });

  describe('POST /v1/profesionales/{profesionalId}/credencial', () => {
    it.each(['presidencia', 'secretaria'] as const)('%s tiene acceso', async (rol) => {
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como(rol))
        .expect(201);
    });
    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer())
          .post(`/v1/profesionales/${PROF_A1}/credencial`)
          .set(como(rol))
          .expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial`)
        .expect(401);
    });
  });

  describe('POST /v1/profesionales/{profesionalId}/credencial/revocar', () => {
    it.each(['presidencia', 'secretaria'] as const)('%s tiene acceso', async (rol) => {
      // Se emite primero para que haya una vigente que revocar.
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como('secretaria'))
        .expect(201);
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
        .set(como(rol))
        .expect(204);
    });
    it.each(['tesoreria', 'administrador-institucion', 'profesional', 'paciente'] as const)(
      '%s recibe 403',
      async (rol) => {
        await request(app.getHttpServer())
          .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
          .set(como(rol))
          .expect(403);
      },
    );
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
        .expect(401);
    });
  });

  describe('GET /v1/profesionales/yo/credencial', () => {
    it.each([
      'presidencia',
      'secretaria',
      'tesoreria',
      'administrador-institucion',
      'paciente',
    ] as const)('%s recibe 403', async (rol) => {
      await request(app.getHttpServer())
        .get('/v1/profesionales/yo/credencial')
        .set(como(rol))
        .expect(403);
    });
    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/profesionales/yo/credencial').expect(401);
    });
  });

  describe('aislamiento entre tenants', () => {
    it('secretaria-b no ve la credencial de un legajo del tenant demo (404)', async () => {
      await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como('secretaria-b'))
        .expect(404);
    });
    it('secretaria-b no puede emitir para un legajo del tenant demo (404)', async () => {
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial`)
        .set(como('secretaria-b'))
        .expect(404);
    });
    it('secretaria-b no puede revocar en un legajo del tenant demo (404)', async () => {
      await request(app.getHttpServer())
        .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
        .set(como('secretaria-b'))
        .expect(404);
    });
  });
});

describe('auditoría de emisión y revocación', () => {
  it('emission y revocación quedan auditadas sin el token', async () => {
    const emision = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial`)
      .set(como('secretaria'))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A1}/credencial/revocar`)
      .set(como('secretaria'))
      .expect(204);
    const filas = await driver.consultarComoAdministrador<{
      accion: string;
      recurso_tipo: string;
      detalle: Record<string, unknown>;
      diff: unknown;
    }>(
      `select accion, recurso_tipo, detalle, diff from ${SCHEMA_A}.auditoria
       where recurso_tipo = 'credencial' and accion in ('credencial.emitir','credencial.revocar')`,
    );
    expect(filas.some((f) => f.accion === 'credencial.emitir')).toBe(true);
    expect(filas.some((f) => f.accion === 'credencial.revocar')).toBe(true);
    const token = tokenDeUrl(emision.body.urlVerificacion);
    for (const fila of filas) {
      expect(JSON.stringify(fila.detalle ?? {})).not.toContain(token);
      expect(JSON.stringify(fila.diff ?? {})).not.toContain(token);
    }
  });
});

describe('HU-1.18: bloqueo por documentación incompleta', () => {
  it('HU-1.18: documentación presentada pero no aprobada bloquea antes de tocar la vigente', async () => {
    const antes = await contarCredenciales(driver, PROF_A3);
    const vigentesAntes = await contarVigentes(driver, PROF_A3);
    const res = await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A3}/credencial`)
      .set(como('secretaria'))
      .expect(409);

    expect(res.body.type).toBe('urn:problema:documentacion_incompleta');
    expect(res.body.codigo).toBe('DOCUMENTACION_INCOMPLETA');
    expect(res.body.documentosFaltantes).toEqual([
      { codigo: 'documento_identidad', nombre: 'Documento de identidad' },
      { codigo: 'titulo', nombre: 'Título habilitante' },
    ]);
    expect(await contarCredenciales(driver, PROF_A3)).toBe(antes);
    expect(await contarVigentes(driver, PROF_A3)).toBe(vigentesAntes);

    // Cuando ambos respaldos quedan aprobados, la misma operación ya puede emitir.
    await request(app.getHttpServer())
      .post('/v1/documentos/51000000-0000-4000-8000-000000000005/aprobar')
      .set(como('secretaria'))
      .expect(200);
    const identidad = await request(app.getHttpServer())
      .post('/v1/documentos')
      .set(como('secretaria'))
      .send({
        profesionalId: PROF_A3,
        tipoDocumentoId: '41000000-0000-4000-8000-000000000002',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/documentos/${identidad.body.id}/aprobar`)
      .set(como('secretaria'))
      .expect(200);
    await request(app.getHttpServer())
      .post(`/v1/profesionales/${PROF_A3}/credencial`)
      .set(como('secretaria'))
      .expect(201);
  });
});
