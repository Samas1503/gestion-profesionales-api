import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PgliteDriver } from '../../../src/database/drivers/pglite.driver';
import { tokenDev } from '../../helpers';
import { crearAppProfesionales, PROF_A1, SCHEMA_A } from './helpers-profesionales';

let app: INestApplication;
let driver: PgliteDriver;
let cerrar: () => Promise<void>;

type Clave = Parameters<typeof tokenDev>[0];
function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

function contieneClave(valor: unknown, claves: string[]): boolean {
  if (!valor || typeof valor !== 'object') return false;
  if (Array.isArray(valor)) return valor.some((x) => contieneClave(x, claves));
  return Object.entries(valor as Record<string, unknown>).some(
    ([clave, item]) => claves.includes(clave) || contieneClave(item, claves),
  );
}

beforeAll(async () => {
  const prueba = await crearAppProfesionales();
  app = prueba.app;
  driver = prueba.driver;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

describe('datosPersonales por rol y auditoría (D21)', () => {
  it.each(['presidencia', 'secretaria'] as const)(
    '%s recibe datosPersonales en el detalle interno',
    async (rol) => {
      const res = await request(app.getHttpServer())
        .get(`/v1/profesionales/${PROF_A1}`)
        .set(como(rol))
        .expect(200);
      expect(res.body.datosPersonales).toEqual({
        dni: '00.000.001',
        fechaNacimiento: '1990-01-02',
        telefono: '+540000000000',
        email: 'ana.ejemplo@ejemplo.invalid',
        domicilio: 'Calle Ejemplo 123',
      });
    },
  );

  it('tesoreria no recibe datosPersonales ni claves personales en ningún nivel', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/profesionales/${PROF_A1}`)
      .set(como('tesoreria'))
      .expect(200);
    expect(res.body).not.toHaveProperty('datosPersonales');
    expect(res.body.credencial).toBeNull();
    expect(
      contieneClave(res.body, ['dni', 'fechaNacimiento', 'telefono', 'email', 'domicilio']),
    ).toBe(false);
  });

  it('secretaria actualiza datos personales como upsert y la auditoría solo nombra campos', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/v1/profesionales/${PROF_A1}`)
      .set(como('secretaria'))
      .send({
        datosPersonales: {
          telefono: '+540000000001',
          domicilio: 'Calle Ejemplo 200',
        },
      })
      .expect(200);
    expect(res.body.datosPersonales.telefono).toBe('+540000000001');
    expect(res.body.datosPersonales.domicilio).toBe('Calle Ejemplo 200');
    expect(res.body.datosPersonales.dni).toBe('00.000.001');

    const edicion = await driver.consultarComoAdministrador<{
      detalle: Record<string, unknown>;
      diff: Record<string, unknown> | null;
    }>(
      `select detalle, diff from ${SCHEMA_A}.auditoria
       where origen='dominio' and accion='datos_personales.editar' and recurso_id=$1
       order by ocurrido_en desc limit 1`,
      [PROF_A1],
    );
    expect(edicion).toHaveLength(1);
    expect(edicion[0].detalle).toEqual({ campos: ['telefono', 'domicilio'] });
    expect(JSON.stringify(edicion[0])).not.toContain('+540000000001');
    expect(JSON.stringify(edicion[0])).not.toContain('Calle Ejemplo 200');
  });

  it('cada lectura con datos personales deja datos_personales.leer sin valores', async () => {
    const lecturas = await driver.consultarComoAdministrador<{
      detalle: Record<string, unknown>;
      diff: Record<string, unknown> | null;
      actor_roles: string[];
    }>(
      `select detalle, diff, actor_roles from ${SCHEMA_A}.auditoria
       where origen='dominio' and accion='datos_personales.leer' and recurso_id=$1`,
      [PROF_A1],
    );
    // Una por presidencia y una por secretaria en los dos primeros casos; la
    // lectura de tesorería no debe existir porque la clave ni se consulta.
    expect(lecturas.length).toBeGreaterThanOrEqual(2);
    expect(lecturas.some((f) => f.actor_roles.includes('tesoreria'))).toBe(false);
    for (const fila of lecturas) {
      expect(fila.detalle).toEqual({});
      expect(fila.diff).toBeNull();
      expect(JSON.stringify(fila)).not.toContain('00.000.001');
      expect(JSON.stringify(fila)).not.toContain('ana.ejemplo@ejemplo.invalid');
      expect(JSON.stringify(fila)).not.toContain('Calle Ejemplo');
    }
  });
});
