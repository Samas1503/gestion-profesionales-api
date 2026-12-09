// Seed de desarrollo ficticio (D14): dos tenants, usuarios dev, unos 30 legajos
// en el tenant demo y 5 en demo-b, con documentos, credenciales, formación y
// contenidos. Idempotente: usa UUID fijos y ON CONFLICT DO NOTHING.
// Solo datos ficticios, sin montos ni datos personales reales.
import { validarConfiguracion } from '../config/validar-configuracion';
import { PgliteDriver } from '../database/drivers/pglite.driver';
import {
  contenidosDemo,
  contenidosDemoB,
  credencialesDe,
  documentosDe,
  formacionesDe,
  profesionalesDemo,
  profesionalesDemoB,
  TIPOS_DOCUMENTO_DEMO,
  TIPOS_DOCUMENTO_DEMO_B,
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
} from './seed/datos';
import {
  insertarContenidos,
  insertarCredenciales,
  insertarDocumentos,
  insertarFormaciones,
  insertarMembresias,
  insertarProfesionales,
  insertarRolesPlataforma,
  insertarTenants,
  insertarTiposDocumento,
  insertarUsuarioInstitucion,
  insertarUsuarios,
} from './seed/insertar';

export async function ejecutarSeed(driver: PgliteDriver): Promise<void> {
  await insertarTenants(driver);
  await insertarUsuarios(driver);
  await insertarUsuarioInstitucion(driver);
  await insertarMembresias(driver);
  await insertarRolesPlataforma(driver);

  const demo = profesionalesDemo();
  const demoB = profesionalesDemoB();
  await insertarProfesionales(driver, [...demo, ...demoB]);

  await insertarTiposDocumento(driver, TENANT_DEMO_ID, TIPOS_DOCUMENTO_DEMO);
  await insertarTiposDocumento(driver, TENANT_DEMO_B_ID, TIPOS_DOCUMENTO_DEMO_B);

  const documentosDemo = documentosDe(demo, TIPOS_DOCUMENTO_DEMO, 0);
  const documentosDemoB = documentosDe(demoB, TIPOS_DOCUMENTO_DEMO_B, 1000);
  await insertarDocumentos(driver, [...documentosDemo, ...documentosDemoB]);

  await insertarCredenciales(driver, [...credencialesDe(demo, 0), ...credencialesDe(demoB, 1000)]);

  await insertarFormaciones(driver, [
    ...formacionesDe(demo, documentosDemo, 0),
    ...formacionesDe(demoB, documentosDemoB, 1000),
  ]);

  await insertarContenidos(driver, [...contenidosDemo(), ...contenidosDemoB()]);
}

async function main() {
  const c = validarConfiguracion(process.env);
  if (c.dbDriver !== 'pglite') throw new Error('db:seed solo implementado para PGlite en fase 1');
  const d = new PgliteDriver(c.pgliteDataDir);
  await d.iniciar();
  try {
    await ejecutarSeed(d);
    console.log(
      'Seed aplicado (idempotente): tenants, usuarios dev, legajos y contenidos ficticios',
    );
  } finally {
    await d.cerrar();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
