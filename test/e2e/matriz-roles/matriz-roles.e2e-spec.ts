import './entorno-de-prueba';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import { secretoAleatorio } from '../../helpers/secretos-de-prueba';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { ACTORES, Actor } from '../../../src/modules/permisos/matriz';
import { ClaveUsuarioDev } from '../../../src/modules/auth/drivers/usuarios-dev';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  alcanceDe,
  OperacionDescubierta,
  parsearOperacionesDelDocumento,
} from './generar-documento';
import {
  CONTENIDO_SEMILLA,
  crearEntornoMatriz,
  PROFESIONAL_SEMILLA,
  resolverRuta,
} from './util-matriz';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';
import { TENANT_DEMO_ID, TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';

/**
 * Matriz e2e endpoint × actor (WI-R). Recorre todas las operaciones del
 * documento Swagger cruzadas con los 9 actores y verifica el comportamiento
 * de los guards: 401 sin token o con token inválido en rutas autenticadas,
 * 403 con codigo SIN_PERMISO en las denegadas, y que el guard de permisos
 * deja pasar a quien tiene alcance si/propio en la MATRIZ.
 */

type ActorDePrueba = Actor | 'token_invalido';

// Los 9 actores: los 8 de la matriz (donde publico significa sin token) más el token inválido.
const ACTORES_DE_PRUEBA: ActorDePrueba[] = [...ACTORES, 'token_invalido'];

const CLAVE_POR_ACTOR: Partial<Record<ActorDePrueba, ClaveUsuarioDev>> = {
  presidencia: 'presidencia',
  secretaria: 'secretaria',
  tesoreria: 'tesoreria',
  administrador_institucion: 'administrador-institucion',
  profesional: 'profesional',
  paciente: 'paciente',
  administrador_plataforma: 'administrador-plataforma',
};

const ROTULO_ACTOR: Record<ActorDePrueba, string> = {
  presidencia: 'presidencia',
  secretaria: 'secretaria',
  tesoreria: 'tesoreria',
  administrador_institucion: 'administrador_institucion',
  profesional: 'profesional',
  paciente: 'paciente',
  administrador_plataforma: 'administrador_plataforma',
  publico: 'público sin token',
  token_invalido: 'token inválido',
};

// El token inválido se genera en cada corrida: nunca un literal en el repo.
const TOKEN_INVALIDO = secretoAleatorio();

// Rutas administrativas cuyo alcance propio se ejerce por /v1/profesionales/yo,
// no por la colección interna (etapa 1 §3 y §7). En ellas el alcance propio
// deniega aunque la celda permiso × rol diga Propio.
const RUTAS_INTERNAS_SIN_ALCANCE_PROPIO = new Set([
  'get /v1/credenciales',
  'get /v1/documentos',
  'patch /v1/documentos/{documentoId}',
  'get /v1/documentos/faltantes',
  'get /v1/profesionales',
  'get /v1/profesionales/{profesionalId}',
  // Colecciones institucionales del pack de cursos y de la declaración
  // jurada: el alcance propio se ejerce por /v1/inscripciones/yo y
  // /v1/declaraciones-juradas/yo, no por la colección del tenant.
  'get /v1/contenidos/{contenidoId}/inscripciones',
  'get /v1/contenidos/{contenidoId}/inscripciones/resumen',
  'get /v1/declaraciones-juradas',
]);

function claveOperacion(op: OperacionDescubierta): string {
  return `${op.metodo} ${op.ruta}`;
}

/**
 * Endpoints @Publico de plataforma pero con credencial propia (etapa 2): la
 * identidad no es la sesión JWT sino el token de portal del paciente o el
 * secreto de Meta (el verify-token del handshake). La matriz no presenta esa
 * credencial, así que para TODO actor —incluido público— el resultado correcto
 * es la denegación uniforme de la credencial ausente o inválida.
 * `POST .../acciones/{token}` no entra: el token viaja en la ruta y uno
 * inexistente responde 404 uniforme, lo que ya cumple la regla de públicas.
 * El POST del webhook tampoco entra: un cuerpo sin eventos responde 200 sin
 * procesar nada (la firma se valida antes en los flujos con contenido; en modo
 * simulado de desarrollo no hay secreto contra el que verificar).
 */
const RUTAS_PUBLICAS_CON_CREDENCIAL_PROPIA = new Map<string, number>([
  ['get /v1/publico/{tenantSlug}/turnos/mios', 401],
  ['post /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/cancelar', 401],
  ['post /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/reprogramar', 401],
  ['get /v1/webhooks/whatsapp/{tenantSlug}', 403],
]);

/**
 * Los casos se enumeran en tiempo de colección desde la tabla del documento
 * (lectura síncrona); dentro del test se verifica que el documento y el
 * Swagger vivo coinciden, así un endpoint nuevo sin regenerar rompe la suite.
 */
const OPERACIONES_DOC = parsearOperacionesDelDocumento(
  readFileSync(join(__dirname, '../../../docs/matriz-endpoints-roles.md'), 'utf8'),
);

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;
let operaciones: OperacionDescubierta[];

/** request_id de cada respuesta, para la verificación de auditoría global. */
const requestIdsAuditables: { actor: string; requestId: string; metodo: string; ruta: string }[] =
  [];

function ejecutar(op: OperacionDescubierta, actor: ActorDePrueba): request.Test {
  const servidor = app.getHttpServer() as never;
  const agente = (request(servidor) as never as Record<string, (r: string) => request.Test>)[
    op.metodo
  ](resolverRuta(op.ruta));
  const clave = CLAVE_POR_ACTOR[actor];
  if (clave) agente.set('Authorization', `Bearer ${tokenDev(clave)}`);
  if (actor === 'token_invalido') agente.set('Authorization', `Bearer ${TOKEN_INVALIDO}`);
  if (op?.esSoloAutenticado) {
    // El registro también cubre a una persona con membresía en otro tenant que
    // se suma a uno nuevo sin X-Tenant-Slug: el destino viaja en el cuerpo.
    return agente.send({ tenantSlug: 'colegio-demo-b', nombreVisible: 'Usuario Ejemplo' });
  }
  return agente.send({});
}

function esPublica(op: OperacionDescubierta): boolean {
  return op.roles?.includes('publico') ?? false;
}

function verificarCaso(
  op: OperacionDescubierta,
  actor: ActorDePrueba,
  res: request.Response,
): void {
  const esperadoCredencialPropia = RUTAS_PUBLICAS_CON_CREDENCIAL_PROPIA.get(claveOperacion(op));
  if (esperadoCredencialPropia !== undefined) {
    expect(res.status).toBe(esperadoCredencialPropia);
    return;
  }
  if (esPublica(op)) {
    // Una ruta pública nunca responde 401 ni 403, sea cual sea el actor.
    expect([401, 403]).not.toContain(res.status);
    return;
  }
  if (actor === 'publico' || actor === 'token_invalido') {
    expect(res.status).toBe(401);
    return;
  }
  if (op.esStub) {
    // Módulo stub de etapa 2, 4 o 5: deny by default, 403 a todo actor autenticado.
    expect(res.status).toBe(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    return;
  }
  if (op.esSoloAutenticado) {
    // Exige solo un token válido: el guard de permisos no aplica. Un 403 de
    // dominio (por ejemplo, una vinculación Google sin identidad verificada)
    // igualmente prueba que la autenticación pasó.
    expect(res.status).not.toBe(401);
    return;
  }
  if (actor === 'administrador_plataforma') {
    // Sin membresía en el tenant: 403 en todo lo de tenant.
    expect(res.status).toBe(403);
    return;
  }
  if (!op.permiso) {
    // Sin permiso declarado ni fila en la matriz: deny by default.
    expect(res.status).toBe(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    return;
  }
  const alcance = alcanceDe(op.permiso, actor as Actor);
  if (actor === 'profesional' && alcance === 'propio') {
    if (RUTAS_INTERNAS_SIN_ALCANCE_PROPIO.has(claveOperacion(op))) {
      expect(res.status).toBe(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
      return;
    }
    if (op.ruta === '/v1/profesionales/{profesionalId}/credencial') {
      // resolverRuta usa un UUID ajeno/inexistente: con alcance propio se niega
      // antes de revelar existencia, igual que HU-1.14 para el legajo de otro.
      expect(res.status).toBe(403);
      expect(res.body.codigo).toBe('SIN_PERMISO');
      return;
    }
  }
  if (
    (op.ruta === '/v1/profesionales/yo' || op.ruta.startsWith('/v1/profesionales/yo/documentos')) &&
    actor !== 'profesional' &&
    (alcance === 'si' || alcance === 'propio')
  ) {
    // /yo es una ruta de autolegajo: los roles administrativos leen por la
    // colección interna y no pueden usarla como atajo (etapa 1 §7).
    expect(res.status).toBe(403);
    expect(res.body.codigo).toBe('SIN_PERMISO');
    return;
  }
  if (alcance === 'si' || alcance === 'propio') {
    // Lo importante: el guard de permisos lo dejó pasar. Puede ser 400 por el
    // body vacío, 404 por el UUID inexistente, 403 PROFESIONAL_NO_VINCULADO o 2xx.
    expect(res.status).not.toBe(401);
    if (res.status === 403) expect(res.body.codigo).not.toBe('SIN_PERMISO');
    return;
  }
  // Alcance 'no', 'a_definir' o permiso sin fila en la matriz: 403.
  expect(res.status).toBe(403);
  expect(res.body.codigo).toBe('SIN_PERMISO');
}

async function esperar<T>(
  fn: () => Promise<T>,
  coincide: (v: T) => boolean,
  ms = 15000,
): Promise<T> {
  const inicio = Date.now();
  for (;;) {
    const valor = await fn();
    if (coincide(valor)) return valor;
    if (Date.now() - inicio > ms) throw new Error('Se agotó la espera de la fila de auditoría');
    await new Promise((r) => setTimeout(r, 60));
  }
}

beforeAll(async () => {
  const entorno = await crearEntornoMatriz();
  app = entorno.app;
  driver = entorno.driver;
  cerrar = entorno.cerrar;
  operaciones = entorno.operaciones;
}, 120000);

afterAll(async () => {
  await cerrar();
});

describe('matriz endpoint × rol e2e', () => {
  it('descubrió operaciones bajo /v1', () => {
    expect(operaciones.length).toBeGreaterThan(10);
    expect(OPERACIONES_DOC.length).toBe(operaciones.length);
  });

  it('toda operación de /v1 publica x-roles, salvo los stubs de etapas 2, 4 y 5 y las rutas solo autenticadas', () => {
    const sinRoles = operaciones
      .filter((op) => !op.roles && !op.esStub && !op.esSoloAutenticado)
      .map((op) => `${op.metodo.toUpperCase()} ${op.ruta} (${op.operationId})`);
    expect(sinRoles).toEqual([]);
  });

  it('el documento y el Swagger vivo describen las mismas operaciones', () => {
    const clave = (op: OperacionDescubierta) =>
      `${op.metodo} ${op.ruta} permiso=${op.permiso ?? '-'} publica=${op.roles?.includes('publico') ? 'si' : 'no'}`;
    expect(operaciones.map(clave).sort()).toEqual(OPERACIONES_DOC.map(clave).sort());
  });

  describe.each(OPERACIONES_DOC.map((op) => [op.metodo.toUpperCase(), op.ruta, op] as const))(
    '%s %s',
    (_metodo, _ruta, op) => {
      it.each(ACTORES_DE_PRUEBA.map((a) => [ROTULO_ACTOR[a], a] as const))(
        `× %s`,
        async (_rotulo, actor) => {
          const res = await ejecutar(op, actor);
          if (actor === 'secretaria' || actor === 'publico') {
            const requestId = res.headers['x-request-id'];
            if (typeof requestId === 'string')
              requestIdsAuditables.push({
                actor: ROTULO_ACTOR[actor],
                requestId,
                metodo: op.metodo.toUpperCase(),
                ruta: op.ruta,
              });
          }
          verificarCaso(op, actor, res);
        },
      );
    },
  );

  describe('aislamiento entre tenants', () => {
    it.each([
      ['GET', `/v1/profesionales/${PROFESIONAL_SEMILLA}`],
      ['GET', `/v1/contenidos/${CONTENIDO_SEMILLA}`],
      ['GET', `/v1/profesionales/${PROFESIONAL_SEMILLA}/credencial`],
    ] as const)('%s %s: secretaria-b recibe 404 y nunca los datos', async (metodo, ruta) => {
      const servidor = app.getHttpServer() as never;
      const res = await (request(servidor) as never as Record<string, (r: string) => request.Test>)
        [metodo.toLowerCase()](ruta)
        .set('Authorization', `Bearer ${tokenDev('secretaria-b')}`)
        .send({});
      expect(res.status).toBe(404);
      const cuerpo = JSON.stringify(res.body ?? {});
      expect(cuerpo).not.toContain('Ana Ejemplo');
      expect(cuerpo).not.toContain('MP-0001');
      expect(cuerpo).not.toContain('Curso de ejemplo');
    });
  });

  describe('auditoría global de la muestra (secretaria y público sin token)', () => {
    it('cada request tiene fila origen solicitud con request_id, status, ip y ocurrido_en', async () => {
      expect(requestIdsAuditables.length).toBeGreaterThan(0);
      const ids = [...new Set(requestIdsAuditables.map((r) => r.requestId))];
      type Fila = {
        request_id: string;
        origen: string;
        status: number | null;
        ip: string | null;
        ocurrido_en: string | null;
      };
      // ADR 0020: las solicitudes con tenant van a <schema>.auditoria y las
      // que no resolvieron tenant (401 sin token, verificación sin ruteo) a
      // public.auditoria_plataforma. La muestra se reparte entre ambas.
      const schemaDemo = nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG);
      const consultar = async (): Promise<Fila[]> => {
        const columnas = 'request_id, origen, status, ip, ocurrido_en';
        const filtro = `origen = 'solicitud' and request_id = any($1)`;
        const [tenant, plataforma] = await Promise.all([
          driver.consultarComoAdministrador<Fila>(
            `select ${columnas} from ${schemaDemo}.auditoria where ${filtro}`,
            [ids],
          ),
          driver.consultarComoAdministrador<Fila>(
            `select ${columnas} from public.auditoria_plataforma where ${filtro}`,
            [ids],
          ),
        ]);
        return [...tenant, ...plataforma];
      };
      const encontradas = await esperar(consultar, (filas) => filas.length >= ids.length);
      const porId = new Map(encontradas.map((f) => [f.request_id, f]));
      const faltantes = ids.filter((id) => !porId.has(id));
      expect(faltantes).toEqual([]);
      for (const id of ids) {
        const fila = porId.get(id);
        expect(fila?.status).toEqual(expect.any(Number));
        expect(fila?.ip).toBeTruthy();
        expect(fila?.ocurrido_en).toBeTruthy();
      }
    }, 30000);
  });
});
