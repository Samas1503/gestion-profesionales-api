import './entorno-de-prueba';
import request from 'supertest';
import { crearAppDePrueba, insertarTenantFicticio } from '../../helpers';
import { TENANT_DEMO_ID, TENANT_DEMO_SLUG } from '../../../src/modules/auth/drivers/usuarios-dev';
import { nombreSchemaTenant } from '../../../src/database/provisionamiento/schema-nombre';

describe('contenidos públicos: paginación con y sin inicio', () => {
  it('recorre todas las páginas, incluido el grupo sin inicio (NULLS LAST)', async () => {
    const prueba = await crearAppDePrueba();
    try {
      await insertarTenantFicticio(prueba.driver, {
        id: TENANT_DEMO_ID,
        slug: 'colegio-podologos-jujuy',
        nombre: 'Colegio Demo',
      });
      const valores = [
        ...[1, 2, 3].map(
          (n) =>
            `('${TENANT_DEMO_ID}','evento','Evento de ejemplo ${n}',true,'2030-0${n}-01T10:00:00Z',null)`,
        ),
        ...[1, 2, 3, 4].map(
          (n) => `('${TENANT_DEMO_ID}','autoridad','Autoridad de ejemplo ${n}',true,null,null)`,
        ),
      ].join(',');
      await prueba.driver.ejecutarComoAdministrador(
        `insert into ${nombreSchemaTenant(TENANT_DEMO_ID, TENANT_DEMO_SLUG)}.contenidos(tenant_id,tipo,titulo,publicado,inicio,fin) values ${valores}`,
      );
      const vistos: string[] = [];
      let cursor: string | null = null;
      for (let vuelta = 0; vuelta < 10; vuelta++) {
        const res = await request(prueba.app.getHttpServer())
          .get('/v1/publico/colegio-podologos-jujuy/contenidos')
          .query({ limite: 2, ...(cursor ? { cursor } : {}) });
        expect(res.status).toBe(200);
        vistos.push(...res.body.datos.map((d: { id: string }) => d.id));
        cursor = res.body.siguienteCursor;
        if (!cursor) break;
      }
      expect(vistos).toHaveLength(7);
      expect(new Set(vistos).size).toBe(7);
    } finally {
      await prueba.cerrar();
    }
  });
});
