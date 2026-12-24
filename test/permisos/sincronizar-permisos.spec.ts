import { crearBaseDePrueba } from '../helpers/base-de-prueba';
import { sincronizarPermisos } from '../../src/modules/permisos/sincronizar-permisos';
import { MATRIZ, ACTORES } from '../../src/modules/permisos/matriz';

describe('sincronizarPermisos', () => {
  it('es idempotente y vuelca la matriz completa', async () => {
    const { driver, cerrar } = await crearBaseDePrueba();
    try {
      await sincronizarPermisos(driver);
      const contar = async (tabla: string) =>
        (
          await driver.consultarComoAdministrador<{ n: number }>(
            `select count(*)::int as n from ${tabla}`,
          )
        )[0].n;

      const permisosEsperados = MATRIZ.length;
      const filasEsperadas = MATRIZ.reduce(
        (total, fila) =>
          total + ACTORES.filter((a) => a !== 'publico' && fila.alcances[a] !== 'no').length,
        0,
      );

      expect(await contar('public.permisos')).toBe(permisosEsperados);
      expect(await contar('public.rol_permiso')).toBe(filasEsperadas);

      const celdaCredencial = await driver.consultarComoAdministrador<{ alcance: string }>(
        `select alcance from public.rol_permiso
         where rol = 'administrador_institucion' and permiso = 'credencial.leer'`,
      );
      expect(celdaCredencial).toEqual([{ alcance: 'si' }]);
      const celdaTurnoManual = await driver.consultarComoAdministrador<{ alcance: string }>(
        `select alcance from public.rol_permiso
         where rol = 'profesional' and permiso = 'turno.crear'`,
      );
      expect(celdaTurnoManual).toEqual([{ alcance: 'propio' }]);

      await sincronizarPermisos(driver);
      expect(await contar('public.permisos')).toBe(permisosEsperados);
      expect(await contar('public.rol_permiso')).toBe(filasEsperadas);
    } finally {
      await cerrar();
    }
  });
});
