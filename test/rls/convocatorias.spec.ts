// RLS del pack de convocatorias/inscripciones (etapa 3, anexo).
import { randomUUID } from 'node:crypto';
import { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import {
  comoRol,
  CONTENIDO_PUBLICADO,
  crearBaseRls,
  presidencia,
  PROF_A1,
  profesional,
  SCHEMA_A,
  secretaria,
  sistema,
  TENANT_A,
  TENANT_B,
  tesoreria,
} from './util-rls';

const CONVOCATORIA_A = 'aa000000-0000-4000-8000-000000000210';
const DISERTANTE_A = 'aa000000-0000-4000-8000-000000000211';
const INSCRIPCION_PROPIA = 'aa000000-0000-4000-8000-000000000212';

describe('RLS: convocatorias e inscripciones', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    ({ driver, cerrar } = await crearBaseRls());
    await driver.ejecutarComoAdministrador(
      `insert into ${SCHEMA_A}.convocatorias(
         id, tenant_id, contenido_id, apertura, cierre, cupo, destinatarios, costo
       ) values(
         '${CONVOCATORIA_A}', '${TENANT_A}', '${CONTENIDO_PUBLICADO}',
         now() - interval '1 hour', now() + interval '1 day', 10,
         array['matriculados','no_matriculados','estudiantes'], null
       )`,
    );
    await driver.ejecutarComoAdministrador(
      `insert into ${SCHEMA_A}.disertantes(
         id, tenant_id, profesional_id, nombre_completo, titulo_profesional, presentacion
       ) values(
         '${DISERTANTE_A}', '${TENANT_A}', null, 'Disertante Ejemplo Ficticio',
         'Docente ficticio', 'Presentación ficticia'
       )`,
    );
    await driver.ejecutarComoAdministrador(
      `insert into ${SCHEMA_A}.curso_disertantes(tenant_id, contenido_id, disertante_id, orden)
       values('${TENANT_A}', '${CONTENIDO_PUBLICADO}', '${DISERTANTE_A}', 0)`,
    );
  }, 120000);

  afterAll(async () => {
    await cerrar();
  });

  it('secretaria inserta convocatorias y tesoreria no', async () => {
    const contenido = randomUUID();
    await comoRol(driver, sistema(TENANT_A), (trx) =>
      trx.query(
        `insert into contenidos(id, tenant_id, tipo, titulo, publicado)
         values($1,$2,'curso','Curso ficticio RLS',true)`,
        [contenido, TENANT_A],
      ),
    );
    const creada = await comoRol(driver, secretaria(TENANT_A), (trx) =>
      trx.query<{ id: string }>(
        `insert into convocatorias(tenant_id, contenido_id, apertura, cierre, destinatarios)
         values($1,$2,now(),now()+interval '1 day',array['matriculados']) returning id`,
        [TENANT_A, contenido],
      ),
    );
    expect(creada).toHaveLength(1);

    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into convocatorias(tenant_id, contenido_id, apertura, cierre, destinatarios)
           values($1,$2,now(),now()+interval '1 day',array['matriculados'])`,
          [TENANT_A, randomUUID()],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('profesional puede insertar solo su autoinscripción matriculada', async () => {
    const creada = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>(
        `insert into inscripciones(
           id, tenant_id, convocatoria_id, curso_titulo, tipo_inscripto, profesional_id,
           nombre_completo, email, registrada_por
         ) values($1,$2,$3,'Curso ficticio RLS','matriculado',$4,'Ana Ejemplo Ficticia',
                  'ana.ficticia@example.invalid',$5)
         returning id`,
        [INSCRIPCION_PROPIA, TENANT_A, CONVOCATORIA_A, PROF_A1, randomUUID()],
      ),
    );
    expect(creada).toHaveLength(1);

    await expect(
      comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
        trx.query(
          `insert into inscripciones(
             tenant_id, convocatoria_id, curso_titulo, tipo_inscripto,
             nombre_completo, email, registrada_por
           ) values($1,$2,'Curso ficticio RLS','no_matriculado','Externo Ejemplo Ficticio',
                    'externo.ficticio@example.invalid',$3)`,
          [TENANT_A, CONVOCATORIA_A, randomUUID()],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('profesional lee solo sus inscripciones y tesoreria lee todas las del tenant', async () => {
    const propias = await comoRol(driver, profesional(TENANT_A, PROF_A1), (trx) =>
      trx.query<{ id: string }>('select id from inscripciones'),
    );
    expect(propias.map((f) => f.id)).toEqual([INSCRIPCION_PROPIA]);

    const deTesoreria = await comoRol(driver, tesoreria(TENANT_A), (trx) =>
      trx.query<{ id: string }>('select id from inscripciones'),
    );
    expect(deTesoreria.map((f) => f.id)).toContain(INSCRIPCION_PROPIA);
  });

  it('tesoreria no inserta inscripciones manuales ni disertantes', async () => {
    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into inscripciones(
             tenant_id, convocatoria_id, curso_titulo, tipo_inscripto,
             nombre_completo, email, registrada_por
           ) values($1,$2,'Curso ficticio RLS','no_matriculado','Externo Ejemplo Ficticio',
                    'externo2.ficticio@example.invalid',$3)`,
          [TENANT_A, CONVOCATORIA_A, randomUUID()],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });

    await expect(
      comoRol(driver, tesoreria(TENANT_A), (trx) =>
        trx.query(
          `insert into disertantes(tenant_id, nombre_completo)
           values($1,'Disertante prohibido ficticio')`,
          [TENANT_A],
        ),
      ),
    ).rejects.toMatchObject({ codigo: '42501' });
  });

  it('las filas del schema vecino queda invisibles aunque se califiquen', async () => {
    const filas = await comoRol(driver, presidencia(TENANT_B), (trx) =>
      trx.query<{ id: string }>(`select id from ${SCHEMA_A}.inscripciones`),
    );
    expect(filas).toHaveLength(0);
  });

  it('las funciones públicas devuelven solo whitelist y no exponen inscriptos ni vínculos', async () => {
    const disertantes = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.contenido_disertantes_publicos($1,$2)`,
      [TENANT_A, CONTENIDO_PUBLICADO],
    );
    expect(disertantes).toHaveLength(1);
    expect(Object.keys(disertantes[0]).sort()).toEqual([
      'nombre_completo',
      'orden',
      'presentacion',
      'titulo_profesional',
    ]);

    const convocatoria = await driver.consultarComoAdministrador<Record<string, unknown>>(
      `select * from ${SCHEMA_A}.curso_convocatoria_publica($1,$2)`,
      [TENANT_A, CONTENIDO_PUBLICADO],
    );
    expect(convocatoria).toHaveLength(1);
    expect(Object.keys(convocatoria[0]).sort()).toEqual([
      'apertura',
      'cierre',
      'costo',
      'cupo',
      'destinatarios',
    ]);
    expect(convocatoria[0]).not.toHaveProperty('inscripciones');
  });
});
