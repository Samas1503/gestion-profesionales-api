// Seed de desarrollo ficticio (D14): dos tenants, usuarios dev, unos 30 legajos
// en el tenant demo y 5 en demo-b, con documentos, credenciales, formación y
// contenidos. Idempotente: usa UUID fijos y ON CONFLICT DO NOTHING.
// Solo datos ficticios, sin montos ni datos personales reales.
// ADR 0020: control plane en public.* y datos de negocio en el schema
// tenant_<slug_seguro>_<uuid12> de cada institución, provisionado antes de sembrar.
import { validarConfiguracionOperacion } from '../config/validar-configuracion';
import { cargarEnvCli } from './cargar-env';
import { DbDriverAdministrador } from '../database/db-driver';
import { crearDriverBase } from '../database/crear-driver';
import { provisionarTenant } from '../database/provisionamiento/provisionar-tenant';
import {
  CONFIGURACION_TENANT_SEED,
  contenidosDemo,
  contenidosDemoB,
  credencialesDe,
  documentosDe,
  formacionesDe,
  horariosDemo,
  profesionalesDemo,
  profesionalesDemoB,
  TIPOS_DOCUMENTO_DEMO,
  TIPOS_DOCUMENTO_DEMO_B,
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  turnosDemo,
} from './seed/datos';
import {
  insertarConfiguracionTenant,
  insertarContenidos,
  insertarCredenciales,
  insertarDocumentos,
  insertarFormaciones,
  insertarHorarios,
  insertarMembresias,
  insertarProfesionales,
  insertarRolesPlataforma,
  insertarTenants,
  insertarTiposDocumento,
  insertarTurnosSemilla,
  insertarUsuarioInstitucion,
  insertarUsuarios,
} from './seed/insertar';

export async function ejecutarSeed(driver: DbDriverAdministrador): Promise<void> {
  // Control plane (public.*): tenants, usuarios, pertenencia, membresías y
  // roles de plataforma.
  await insertarTenants(driver);

  // Data plane (ADR 0020): provisiona los schemas tenant_<slug_seguro>_<uuid12> después de
  // insertar los tenants y antes de cualquier dato de negocio. Idempotente.
  await provisionarTenant(driver, TENANT_DEMO_ID);
  await provisionarTenant(driver, TENANT_DEMO_B_ID);

  await insertarUsuarios(driver);
  await insertarUsuarioInstitucion(driver);
  await insertarMembresias(driver);
  await insertarRolesPlataforma(driver);

  // Configuración operativa del tenant en <schema>.configuracion(datos):
  // incluye credencial.urlVerificacionBase.
  await insertarConfiguracionTenant(driver, TENANT_DEMO_ID, CONFIGURACION_TENANT_SEED);
  await insertarConfiguracionTenant(driver, TENANT_DEMO_B_ID, CONFIGURACION_TENANT_SEED);

  const demo = profesionalesDemo();
  const demoB = profesionalesDemoB();
  await insertarProfesionales(driver, [...demo, ...demoB]);

  // Agenda de la etapa 2: franjas horarias de los primeros legajos demo y unos
  // turnos ficticios de la semana corriente reservados por la vía de dominio.
  await insertarHorarios(driver, horariosDemo());
  await insertarTurnosSemilla(driver, turnosDemo());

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
  cargarEnvCli();
  const c = validarConfiguracionOperacion(process.env);
  if (c.nodeEnv === 'production')
    throw new Error('db:seed carga datos ficticios y no corre en producción');
  const d = crearDriverBase(c, c.databaseUrlUnpooled);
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
