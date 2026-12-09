import { crearBaseDePrueba } from '../helpers/base-de-prueba';
describe('migraciones', () => {
  it('aplican todas', async () => {
    const { cerrar } = await crearBaseDePrueba();
    await cerrar();
  });
});
