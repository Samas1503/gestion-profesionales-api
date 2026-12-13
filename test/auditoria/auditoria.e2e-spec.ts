import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { crearAppDePrueba, insertarMembresia, insertarTenantFicticio, tokenDev } from '../helpers';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import { nombreSchemaTenant } from '../../src/database/provisionamiento/schema-nombre';
import { AuditoriaService } from '../../src/modules/auditoria/auditoria.service';
import { ENMASCARADO } from '../../src/modules/auditoria/campos-auditables';
import {
  TENANT_DEMO_ID,
  TENANT_DEMO_SLUG,
  TENANT_DEMO_B_ID,
  TENANT_DEMO_B_SLUG,
  USUARIOS_DEV,
} from '../../src/modules/auth/drivers/usuarios-dev';

/**
 * ADR 0020 §10: la auditoría se separa en dos líneas.
 * - Las acciones y requests resueltas a una institución van a
 *   `<tenant_<slug_seguro>_<uuid12>>.auditoria`, con cadena de hash propia por schema.
 * - Los eventos sin tenant (401 sin sesión, 404 sin ruta, slug inexistente,
 *   administración de plataforma) van a `public.auditoria_plataforma`.
 * La tabla compartida legacy `public.auditoria` ya no existe.
 */
const SCHEMA_A = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
const SCHEMA_B = nombreSchemaTenant(TENANT_DEMO_B_ID, TENANT_DEMO_B_SLUG);
const TABLA_A = `${SCHEMA_A}.auditoria`;
const TABLA_B = `${SCHEMA_B}.auditoria`;
const TABLA_PLATAFORMA = 'public.auditoria_plataforma';

/**
 * Seed ficticio de usuarios validados. No usa insertarDatosAuthDePrueba porque
 * la membresía exige usuario_institucion validado y usuario activo (WI-U).
 * Usuarios/membresías quedan en control plane (public.*, ADR 0020); los datos
 * de cada institución van a su schema.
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
  // Un usuario con membresía solo en el tenant B: sus requests auditadas deben
  // caer en el schema de B y no en el de A (separación por schema).
  await insertarMembresia(driver, {
    tenantId: TENANT_DEMO_B_ID,
    userId: USUARIOS_DEV['presidencia-b'],
    rol: 'presidencia',
  });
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

/** Lee cualquier línea de auditoría como administrador (saltea RLS). */
async function filasEn(
  driver: PgliteDriver,
  tabla: string,
  donde = '',
  params: unknown[] = [],
): Promise<FilaAuditoria[]> {
  return driver.consultarComoAdministrador<FilaAuditoria>(
    `select * from ${tabla} ${donde} order by ocurrido_en, id`,
    params,
  );
}

const filasTenant = (driver: PgliteDriver, donde = '', params: unknown[] = []) =>
  filasEn(driver, TABLA_A, donde, params);
const filasTenantB = (driver: PgliteDriver, donde = '', params: unknown[] = []) =>
  filasEn(driver, TABLA_B, donde, params);
const filasPlataforma = (driver: PgliteDriver, donde = '', params: unknown[] = []) =>
  filasEn(driver, TABLA_PLATAFORMA, donde, params);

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

/** Filas cuya huella no coincide con hash_anterior || fila canónica, por línea. */
async function contarAlteracionesDeCadena(driver: PgliteDriver, tabla: string): Promise<number> {
  const rows = await driver.consultarComoAdministrador<{ cantidad: string }>(
    `select count(*)::text as cantidad
       from ${tabla}
      where hash is not null
        and hash <> encode(digest(coalesce(hash_anterior, '') || ${CANONICO}, 'sha256'), 'hex')`,
  );
  return Number(rows[0].cantidad);
}

/**
 * Enlaces de la cadena que no cuelgan de una fila de la misma tabla: si el
 * hash_anterior de una fila no existe como hash en su propia línea, la cadena
 * estaría continuando en otro schema (la cadena es por schema, ADR 0020).
 */
async function enlacesQueCuelganDeOtraLinea(driver: PgliteDriver, tabla: string): Promise<number> {
  const rows = await driver.consultarComoAdministrador<{ cantidad: string }>(
    `select count(*)::text as cantidad
       from ${tabla} actual
      where actual.hash_anterior is not null
        and not exists (select 1 from ${tabla} prev where prev.hash = actual.hash_anterior)`,
  );
  return Number(rows[0].cantidad);
}

describe('auditoría por línea e2e (ADR 0020: tenant y plataforma)', () => {
  let app: INestApplication;
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  const contextoTenantA = {
    tenantId: TENANT_DEMO_ID,
    userId: null,
    roles: ['presidencia'],
    profesionalId: null,
  };
  const contextoSinTenant = {
    tenantId: null,
    userId: null,
    roles: [] as string[],
    profesionalId: null,
  };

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

  it('la tabla compartida legacy public.auditoria ya no existe', async () => {
    const filas = await driver.consultarComoAdministrador<{ existe: string | null }>(
      `select to_regclass('public.auditoria') as existe`,
    );
    expect(filas[0].existe).toBeNull();
    const plataforma = await driver.consultarComoAdministrador<{ existe: string | null }>(
      `select to_regclass('public.auditoria_plataforma') as existe`,
    );
    expect(plataforma[0].existe).not.toBeNull();
  });

  it('una request exitosa autenticada genera fila en la auditoría del tenant', async () => {
    await request(app.getHttpServer())
      .get('/v1/auditoria')
      .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
      .expect(200);
    const encontradas = await esperar(
      () => filasTenant(driver, "where origen = 'solicitud' and accion = 'auditoria.listar'"),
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
    // Separación: un evento resuelto al tenant no cae en la línea de plataforma.
    expect(await filasPlataforma(driver, "where accion = 'auditoria.listar'")).toHaveLength(0);
  });

  it('una request autenticada del tenant B audita en el schema de B, no en el de A', async () => {
    await request(app.getHttpServer())
      .get('/v1/auditoria')
      .set('Authorization', `Bearer ${tokenDev('presidencia-b')}`)
      .expect(200);
    const encontradas = await esperar(
      () =>
        filasTenantB(
          driver,
          "where origen = 'solicitud' and accion = 'auditoria.listar' and actor_user_id = $1",
          [USUARIOS_DEV['presidencia-b']],
        ),
      (f) => f.length > 0,
    );
    expect(encontradas[0].tenant_id).toBe(TENANT_DEMO_B_ID);
    // La separación es por schema: nada del tenant B quedó en la tabla de A.
    expect(await filasTenant(driver, 'where tenant_id = $1', [TENANT_DEMO_B_ID])).toHaveLength(0);
    expect(await filasTenantB(driver, 'where tenant_id = $1', [TENANT_DEMO_ID])).toHaveLength(0);
  });

  it('401 sin token genera fila denegado en auditoria_plataforma, sin tenant', async () => {
    await request(app.getHttpServer()).get('/v1/profesionales').expect(401);
    const encontradas = await esperar(
      () => filasPlataforma(driver, "where accion = 'auth.token_invalido'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].resultado).toBe('denegado');
    expect(encontradas[0].status).toBe(401);
    expect(encontradas[0].origen).toBe('solicitud');
    expect(encontradas[0].tenant_id).toBeNull();
    // Separación inversa: el evento sin tenant no cae en la auditoría del tenant.
    expect(await filasTenant(driver, "where accion = 'auth.token_invalido'")).toHaveLength(0);
  });

  it('403 por deny-by-default con sesión queda en la auditoría del tenant', async () => {
    // Una ruta stub de etapa futura niega a cualquier rol (deny-by-default canónico);
    // /v1/turnos ya no sirve porque secretaria tiene turno.leer (HU-2.18).
    await request(app.getHttpServer())
      .get('/v1/finanzas/movimientos')
      .set('Authorization', `Bearer ${tokenDev('secretaria')}`)
      .expect(403);
    const encontradas = await esperar(
      () => filasTenant(driver, "where accion = 'auth.acceso_denegado'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].resultado).toBe('denegado');
    expect(encontradas[0].status).toBe(403);
    expect(encontradas[0].tenant_id).toBe(TENANT_DEMO_ID);
  });

  it('una request pública resuelta por slug audita en el schema del tenant', async () => {
    await request(app.getHttpServer())
      .get('/v1/publico/colegio-podologos-jujuy/padron')
      .expect(200);
    const encontradas = await esperar(
      () => filasTenant(driver, "where accion = 'padron.consultar'"),
      (f) => f.length > 0,
    );
    // Resuelta al tenant aunque no haya sesión: actor null, tenant fijo.
    expect(encontradas[0].tenant_id).toBe(TENANT_DEMO_ID);
    expect(encontradas[0].actor_user_id).toBeNull();
    expect(await filasPlataforma(driver, "where accion = 'padron.consultar'")).toHaveLength(0);
  });

  it('una request pública con slug inexistente audita en plataforma con tenant NULL', async () => {
    await request(app.getHttpServer()).get('/v1/publico/slug-que-no-existe/padron').expect(404);
    const encontradas = await esperar(
      () => filasPlataforma(driver, "where accion = 'padron.consultar' and status = 404"),
      (f) => f.length > 0,
    );
    // Tenant inexistente: el servidor no resuelve institución, va a plataforma.
    expect(encontradas[0].tenant_id).toBeNull();
    expect(encontradas[0].resultado).toBe('fallido');
  });

  it('404 de ruta inexistente genera fila en plataforma con ruta (sin ruta)', async () => {
    await request(app.getHttpServer()).get('/v1/ruta-que-no-existe').expect(404);
    const encontradas = await esperar(
      () => filasPlataforma(driver, "where ruta = '(sin ruta)'"),
      (f) => f.length > 0,
    );
    expect(encontradas[0].status).toBe(404);
    expect(encontradas[0].resultado).toBe('fallido');
    expect(encontradas[0].tenant_id).toBeNull();
  });

  it('/health no genera fila de solicitud en ninguna línea', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    // Se espera un poco por si hubiera una escritura errónea.
    await new Promise((r) => setTimeout(r, 400));
    expect(await filasTenant(driver, "where ruta like '%health%'")).toHaveLength(0);
    expect(await filasTenantB(driver, "where ruta like '%health%'")).toHaveLength(0);
    expect(await filasPlataforma(driver, "where ruta like '%health%'")).toHaveLength(0);
  });

  it('UPDATE y DELETE como app_user dan 42501 en ambas líneas (append-only)', async () => {
    // Línea tenant: la tabla vive en el schema del tenant.
    await expect(
      driver.transaccion(contextoTenantA, (trx) =>
        trx.query(`update ${TABLA_A} set accion = 'x.y'`),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    await expect(
      driver.transaccion(contextoTenantA, (trx) => trx.query(`delete from ${TABLA_A}`)),
    ).rejects.toMatchObject({ codigo: '42501' });
    // Línea plataforma: transacción sin tenant (search_path app,public).
    await expect(
      driver.transaccion(contextoSinTenant, (trx) =>
        trx.query(`update ${TABLA_PLATAFORMA} set accion = 'x.y'`),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    await expect(
      driver.transaccion(contextoSinTenant, (trx) => trx.query(`delete from ${TABLA_PLATAFORMA}`)),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('INSERT directo como app_user falla en ambas líneas: la escritura es solo por la función', async () => {
    await expect(
      driver.transaccion(contextoTenantA, (trx) =>
        trx.query(
          `insert into ${TABLA_A}(tenant_id, accion, recurso_tipo)
           values($1, 'profesional.crear', 'profesional')`,
          [TENANT_DEMO_ID],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
    await expect(
      driver.transaccion(contextoSinTenant, (trx) =>
        trx.query(
          `insert into ${TABLA_PLATAFORMA}(accion, recurso_tipo)
           values('profesional.crear', 'profesional')`,
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('la cadena de hash es por schema: íntegra en cada línea y detecta filas alteradas', async () => {
    // Filas nuevas por línea, dentro de la transacción que corresponde:
    // A y B escriben en su schema; sin tenant escribe en plataforma.
    const service = app.get(AuditoriaService);
    const escribirEn = (tenantId: string | null) =>
      driver.transaccion(
        {
          tenantId,
          userId: null,
          roles: tenantId ? ['sistema'] : [],
          profesionalId: null,
        },
        (trx) =>
          service.registrar(trx, {
            accion: 'legajo.importar',
            recursoTipo: 'legajo',
            recursoId: null,
          }),
      );
    await escribirEn(TENANT_DEMO_ID);
    await escribirEn(TENANT_DEMO_ID);
    await escribirEn(TENANT_DEMO_B_ID);
    await escribirEn(TENANT_DEMO_B_ID);
    await escribirEn(null);

    // Cada línea verifica su propia cadena.
    expect(await contarAlteracionesDeCadena(driver, TABLA_A)).toBe(0);
    expect(await contarAlteracionesDeCadena(driver, TABLA_B)).toBe(0);
    expect(await contarAlteracionesDeCadena(driver, TABLA_PLATAFORMA)).toBe(0);

    // La cadena arranca en cada schema: la fila encadenada más vieja no cuelga
    // de ninguna línea y cada enlace apunta a un hash de la misma tabla.
    for (const tabla of [TABLA_A, TABLA_B, TABLA_PLATAFORMA]) {
      const conHash = await filasEn(driver, tabla, 'where hash is not null');
      expect(conHash.length).toBeGreaterThan(0);
      expect(conHash[0].hash_anterior).toBeNull();
      expect(await enlacesQueCuelganDeOtraLinea(driver, tabla)).toBe(0);
    }
    // Y encadena: hay filas posteriores con hash_anterior en cada línea.
    expect((await filasTenant(driver, 'where hash_anterior is not null')).length).toBeGreaterThan(
      0,
    );
    expect((await filasTenantB(driver, 'where hash_anterior is not null')).length).toBeGreaterThan(
      0,
    );

    // Se altera una fila como administrador (saltea RLS por ser superuser).
    const victima = (await filasTenant(driver, 'where hash is not null'))[0];
    await driver.ejecutarComoAdministrador(
      `update ${TABLA_A} set accion = 'padron.alterado' where id = '${victima.id}'`,
    );
    // Solo la línea alterada detecta la ruptura; las otras siguen íntegras.
    expect(await contarAlteracionesDeCadena(driver, TABLA_A)).toBeGreaterThan(0);
    expect(await contarAlteracionesDeCadena(driver, TABLA_B)).toBe(0);
    expect(await contarAlteracionesDeCadena(driver, TABLA_PLATAFORMA)).toBe(0);
    // Se restaura la fila para dejar la línea íntegra para los demás tests.
    await driver.ejecutarComoAdministrador(
      `update ${TABLA_A} set accion = '${victima.accion}' where id = '${victima.id}'`,
    );
    expect(await contarAlteracionesDeCadena(driver, TABLA_A)).toBe(0);
  });

  it('el diff enmascara campos fuera de la lista blanca (línea tenant)', async () => {
    const service = app.get(AuditoriaService);
    const registrar = (
      recursoId: string,
      antes: Record<string, unknown>,
      despues: Record<string, unknown>,
    ) =>
      driver.transaccion(
        { tenantId: TENANT_DEMO_ID, userId: null, roles: ['sistema'], profesionalId: null },
        (trx) =>
          service.registrar(trx, {
            accion: 'profesional.actualizar',
            recursoTipo: 'profesional',
            recursoId,
            antes,
            despues,
          }),
      );
    await registrar(
      '30000000-0000-4000-8000-000000000099',
      { estadoHabilitacion: 'en_tramite', dni: '00000000' },
      { estadoHabilitacion: 'habilitado', dni: '00000000' },
    );
    const encontradas = await esperar(
      () =>
        filasTenant(
          driver,
          "where origen = 'dominio' and accion = 'profesional.actualizar' and recurso_id = '30000000-0000-4000-8000-000000000099'",
        ),
      (f) => f.length > 0,
    );
    const diff = encontradas[0].diff as Record<string, unknown>;
    expect(diff.estadoHabilitacion).toEqual({ antes: 'en_tramite', despues: 'habilitado' });
    // dni no cambió: ni siquiera figura. Un campo prohibido cambiado se enmascara.
    expect(diff.dni).toBeUndefined();

    await registrar(
      '30000000-0000-4000-8000-000000000098',
      { telefono: '+540000000000', campoInterno: 'a' },
      { telefono: '+540000000001', campoInterno: 'b' },
    );
    const enmascaradas = await esperar(
      () =>
        filasTenant(
          driver,
          "where origen = 'dominio' and recurso_id = '30000000-0000-4000-8000-000000000098'",
        ),
      (f) => f.length > 0,
    );
    const diff2 = enmascaradas[0].diff as Record<string, unknown>;
    expect(diff2.telefono).toBe(ENMASCARADO);
    expect(diff2.campoInterno).toBe(ENMASCARADO);
    expect(JSON.stringify(diff2)).not.toContain('+540000000001');
    // El evento de dominio del tenant tampoco aparece en plataforma.
    expect(await filasPlataforma(driver, "where accion = 'profesional.actualizar'")).toHaveLength(
      0,
    );
  });

  describe('GET /v1/auditoria', () => {
    it('presidencia lee 200 y la lectura queda auditada en el schema del tenant', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/auditoria')
        .set('Authorization', `Bearer ${tokenDev('presidencia')}`)
        .expect(200);
      expect(Array.isArray(res.body.datos)).toBe(true);
      const fila = res.body.datos[0];
      expect(fila).toMatchObject({ accion: expect.any(String), ocurridoEn: expect.any(String) });
      expect(fila.detalle).toBeUndefined();
      await esperar(
        () => filasTenant(driver, "where accion = 'auditoria.listar' and resultado = 'exito'"),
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
