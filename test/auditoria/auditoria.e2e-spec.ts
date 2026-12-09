import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, insertarTenantFicticio, tokenDev } from '../helpers';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { AuditoriaService } from '../../src/modules/auditoria/auditoria.service';
import { ENMASCARADO } from '../../src/modules/auditoria/campos-auditables';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_B_ID,
  USUARIOS_DEV,
} from '../../src/modules/auth/drivers/usuarios-dev';

/**
 * Seed ficticio de usuarios validados. No usa insertarDatosAuthDePrueba porque
 * la membresía exige usuario_institucion validado y usuario activo (WI-U).
 */
async function insertarDatosDePrueba(driver: PgliteDriver): Promise<void> {
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_ID,
    slug: 'colegio-podologos-jujuy',
    nombre: 'Colegio Demo',
  });
  await insertarTenantFicticio(driver, {
    id: TENANT_DEMO_B_ID,
    slug: 'colegio-demo-b',
    nombre: 'Colegio Demo B',
  });
  const membresias: [string, string][] = [
    ['presidencia', USUARIOS_DEV.presidencia],
    ['secretaria', USUARIOS_DEV.secretaria],
    ['administrador_institucion', USUARIOS_DEV['administrador-institucion']],
  ];
  for (const [rol, userId] of membresias) {
    await driver.ejecutarComoAdministrador(
      `insert into public.usuarios(id, auth_proveedor, nombre_visible, estado)
       values('${userId}', 'dev', 'Ana Ejemplo', 'activo') on conflict (id) do nothing`,
    );
    await driver.ejecutarComoAdministrador(
      `insert into public.usuario_institucion(tenant_id, user_id, estado_validacion, validado_en)
       values('${TENANT_DEMO_ID}', '${userId}', 'validado', now())`,
    );
    await driver.ejecutarComoAdministrador(
      `insert into public.membresias(tenant_id, user_id, rol) values('${TENANT_DEMO_ID}', '${userId}', '${rol}')`,
    );
  }
}

type FilaAuditoria = {
  id: string;
  tenant_id: string | null;
  origen: string;
  accion: string;
  recurso_tipo: string;
  actor_user_id: string | null;
  actor_roles: string[];
  request_id: string | null;
  metodo: string | null;
  ruta: string | null;
  status: number | null;
  resultado: string | null;
  ip: string | null;
  user_agent: string | null;
  ocurrido_en: string;
  diff: Record<string, unknown> | null;
  hash: string | null;
  hash_anterior: string | null;
};

async function filas(driver: PgliteDriver, donde = '', params: unknown[] = []) {
  return driver.consultarComoAdministrador<FilaAuditoria>(
    `select * from public.auditoria ${donde} order by ocurrido_en, id`,
    params,
  );
}

/** Las filas de solicitud se escriben en res.on('finish'), después de la respuesta. */
async function esperar<T>(
  fn: () => Promise<T>,
  coincide: (v: T) => boolean,
  ms = 5000,
): Promise<T> {
  const inicio = Date.now();
  for (;;) {
    const valor = await fn();
    if (coincide(valor)) return valor;
    if (Date.now() - inicio > ms) throw new Error('Se agotó la espera de la fila de auditoría');
    await new Promise((r) => setTimeout(r, 60));
  }
}

const CANONICO = `concat_ws('|',
  coalesce(tenant_id::text, ''),
  coalesce(actor_user_id::text, ''),
  coalesce(array_to_string(actor_roles, ','), ''),
  coalesce(accion, ''),
  coalesce(recurso_tipo, ''),
  coalesce(recurso_id::text, ''),
  coalesce(request_id::text, ''),
  coalesce(metodo, ''),
  coalesce(ruta, ''),
  coalesce(status::text, ''),
  coalesce(resultado, ''),
  coalesce(ip::text, ''),
  coalesce(user_agent, ''),
  coalesce(detalle::text, ''),
  coalesce(diff::text, '')
)`;

async function contarAlteracionesDeCadena(driver: PgliteDriver): Promise<number> {
  const rows = await driver.consultarComoAdministrador<{ cantidad: string }>(
    `select count(*)::text as cantidad
       from public.auditoria
      where hash is not null
        and hash <> encode(digest(coalesce(hash_anterior, '') || ${CANONICO}, 'sha256'), 'hex')`,
  );
  return Number(rows[0].cantidad);
}

describe('auditoría global e2e', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    const prueba = await crearAppDePrueba();
    app = prueba.app;
    driver = prueba.driver;
    cerrar = prueba.cerrar;
    await insertarDatosDePrueba(driver);
  }, 60000);

  afterAll(async () => {
    await cerrar();
  });

  it('una request exitosa autenticada genera fila de solicitud completa', async () => {
    await request(app.getHttpServer())
      .get('/v1/auditoria')
      .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
      .expect(200);
    const encontradas = await esperar(
      () => filas(driver, "where origen = 'solicitud' and accion = 'auditoria.listar'"),
      (f) => f.length > 0,
    );
    const fila = encontradas[0];
    expect(fila.tenant_id).toBe(TENANT_DEMO_ID);
    expect(fila.actor_user_id).toBe(USUARIOS_DEV.presidencia);
    expect(fila.actor_roles).toContain('presidencia');
    expect(fila.metodo).toBe('GET');
    expect(fila.ruta).toContain('auditoria');
    expect(fila.ruta).not.toContain('?');
    expect(fila.status).toBe(200);
    expect(fila.resultado).toBe('exito');
    expect(fila.ip).toBeTruthy();
    expect(fila.request_id).toMatch(/^[0-9a-f-]{36}$/);
    // timestamptz con zona: texto parseable a fecha.
    expect(Number.isNaN(new Date(fila.ocurrido_en).getTime())).toBe(false);
  });

  it('401 sin token genera fila denegado con auth.token_invalido', async () => {
    await request(app.getHttpServer()).get('/v1/profesionales').expect(401);
    const encontradas = await esperar(
      () => filas(driver, "where accion = 'auth.token_invalido'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].resultado).toBe('denegado');
    expect(encontradas[0].status).toBe(401);
    expect(encontradas[0].origen).toBe('solicitud');
  });

  it('403 por deny-by-default genera fila denegado con auth.acceso_denegado', async () => {
    await request(app.getHttpServer())
      .get('/v1/profesionales')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .expect(403);
    const encontradas = await esperar(
      () => filas(driver, "where accion = 'auth.acceso_denegado'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].resultado).toBe('denegado');
    expect(encontradas[0].status).toBe(403);
  });

  it('404 de ruta inexistente genera fila con ruta (sin ruta)', async () => {
    await request(app.getHttpServer()).get('/v1/ruta-que-no-existe').expect(404);
    const encontradas = await esperar(
      () => filas(driver, "where ruta = '(sin ruta)'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].status).toBe(404);
    expect(encontradas[0].resultado).toBe('fallido');
  });

  it('/health no genera fila de solicitud', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    // Se espera un poco por si hubiera una escritura errónea.
    await new Promise((r) => setTimeout(r, 400));
    const encontradas = await filas(driver, "where ruta like '%health%'");
    expect(encontradas).toHaveLength(0);
  });

  it('UPDATE y DELETE sobre auditoria como app_user dan 42501', async () => {
    await expect(
      driver.transaccion(
        { tenantId: TENANT_DEMO_ID, userId: null, roles: ['presidencia'], profesionalId: null },
        (trx) => trx.query("update public.auditoria set accion = 'x.y'"),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    await expect(
      driver.transaccion(
        { tenantId: TENANT_DEMO_ID, userId: null, roles: ['presidencia'], profesionalId: null },
        (trx) => trx.query('delete from public.auditoria'),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('INSERT directo como app_user falla: la escritura es solo por la función', async () => {
    await expect(
      driver.transaccion(
        { tenantId: TENANT_DEMO_ID, userId: null, roles: ['presidencia'], profesionalId: null },
        (trx) =>
          trx.query(
            `insert into public.auditoria(tenant_id, accion, recurso_tipo)
             values($1, 'profesional.crear', 'profesional')`,
            [TENANT_DEMO_ID],
          ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('la cadena de hash es íntegra y detecta una fila alterada', async () => {
    // Hay filas con hash de los tests anteriores (cadena activada por defecto).
    const conHash = await esperar(
      () => filas(driver, 'where hash is not null'),
      (f) => f.length > 0,
    );
    expect(conHash.length).toBeGreaterThan(0);
    expect(await contarAlteracionesDeCadena(driver)).toBe(0);
    // La cadena encadena: alguna fila posterior tiene hash_anterior.
    const encadenadas = await filas(driver, 'where hash_anterior is not null');
    expect(encadenadas.length).toBeGreaterThan(0);

    // Se altera una fila como administrador (saltea RLS por ser superuser).
    const victima = conHash[0];
    await driver.ejecutarComoAdministrador(
      `update public.auditoria set accion = 'padron.alterado' where id = '${victima.id}'`,
    );
    expect(await contarAlteracionesDeCadena(driver)).toBeGreaterThan(0);
  });

  it('el diff enmascara campos fuera de la lista blanca', async () => {
    const service = app.get(AuditoriaService);
    await driver.transaccion(
      { tenantId: TENANT_DEMO_ID, userId: null, roles: ['sistema'], profesionalId: null },
      (trx) =>
        service.registrar(trx, {
          accion: 'profesional.actualizar',
          recursoTipo: 'profesional',
          recursoId: '30000000-0000-4000-8000-000000000099',
          antes: { estadoHabilitacion: 'en_tramite', dni: '00000000' },
          despues: { estadoHabilitacion: 'habilitado', dni: '00000000' },
        }),
    );
    const encontradas = await esperar(
      () =>
        filas(
          driver,
          "where origen = 'dominio' and accion = 'profesional.actualizar' and recurso_id = '30000000-0000-4000-8000-000000000099'",
        ),
      (f) => f.length > 0,
    );
    const diff = encontradas[0].diff as Record<string, unknown>;
    expect(diff.estadoHabilitacion).toEqual({ antes: 'en_tramite', despues: 'habilitado' });
    // dni no cambió: ni siquiera figura. Un campo prohibido cambiado se enmascara.
    expect(diff.dni).toBeUndefined();

    await driver.transaccion(
      { tenantId: TENANT_DEMO_ID, userId: null, roles: ['sistema'], profesionalId: null },
      (trx) =>
        service.registrar(trx, {
          accion: 'profesional.actualizar',
          recursoTipo: 'profesional',
          recursoId: '30000000-0000-4000-8000-000000000098',
          antes: { telefono: '+540000000000', campoInterno: 'a' },
          despues: { telefono: '+540000000001', campoInterno: 'b' },
        }),
    );
    const enmascaradas = await esperar(
      () =>
        filas(
          driver,
          "where origen = 'dominio' and recurso_id = '30000000-0000-4000-8000-000000000098'",
        ),
      (f) => f.length > 0,
    );
    const diff2 = enmascaradas[0].diff as Record<string, unknown>;
    expect(diff2.telefono).toBe(ENMASCARADO);
    expect(diff2.campoInterno).toBe(ENMASCARADO);
    expect(JSON.stringify(diff2)).not.toContain('+540000000001');
  });

  describe('GET /v1/auditoria', () => {
    it('presidencia lee 200 y la lectura queda auditada', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/auditoria')
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .expect(200);
      expect(Array.isArray(res.body.datos)).toBe(true);
      const fila = res.body.datos[0];
      expect(fila).toMatchObject({ accion: expect.any(String), ocurridoEn: expect.any(String) });
      expect(fila.detalle).toBeUndefined();
      await esperar(
        () => filas(driver, "where accion = 'auditoria.listar' and resultado = 'exito'"),
        (f) => f.length > 0,
      );
    });

    it('administrador_institucion también lee 200', async () => {
      await request(app.getHttpServer())
        .get('/v1/auditoria')
        .set('Authorization', `Bearer ${tokenDev('administrador-institucion')}`)
        .expect(200);
    });

    it('secretaria recibe 403', async () => {
      await request(app.getHttpServer())
        .get('/v1/auditoria')
        .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
        .expect(403);
    });

    it('sin token recibe 401', async () => {
      await request(app.getHttpServer()).get('/v1/auditoria').expect(401);
    });

    it('filtra por resultado y pagina con cursor', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/auditoria?resultado=exito&limite=2')
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .expect(200);
      expect(res.body.datos.length).toBeLessThanOrEqual(2);
      for (const item of res.body.datos) expect(item.resultado).toBe('exito');
      if (res.body.siguienteCursor) {
        const segunda = await request(app.getHttpServer())
          .get(`/v1/auditoria?resultado=exito&limite=2&cursor=${res.body.siguienteCursor}`)
          .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
          .expect(200);
        expect(Array.isArray(segunda.body.datos)).toBe(true);
      }
    });
  });
});
