// Importador CLI conciliado (HU-1.10, HU-1.11, RN-1.12, D11, D22).
//
// Uso:
//   node dist/cli/importar.js --tenant <slug> --mapeo <ruta> --fuente <nombre=ruta>...
//     [--simular | --aplicar --resoluciones <ruta>] [--reporte <ruta>]
//
// Códigos de salida:
//   0  éxito (la simulación sale 0 aunque haya conflictos: son parte del reporte)
//   1  error inesperado
//   2  argumentos, rutas o mapeo inválidos (incluye rutas dentro del repo fuera de data-local/)
//   3  resoluciones incompletas o inválidas: no se escribió nada
//   4  tenant inexistente
//   5  no se pudo leer una fuente
//
// La salida de consola solo muestra conteos, números de fila e ids de
// conflicto: nunca nombres, documentos ni matrículas.
import { validarConfiguracionOperacion } from '../config/validar-configuracion';
import { cargarEnvCli } from './cargar-env';
import { crearDriverBase } from '../database/crear-driver';
import { aplicarMigracionesGlobales } from '../database/migraciones/runner';
import { provisionarTenant } from '../database/provisionamiento/provisionar-tenant';
import { ejecutarImportacion, FuenteEntrada, SALIDA } from './importador/importador';
import { basename } from 'node:path';

const AYUDA = `Importador de legajos conciliado (sin datos personales en consola)

Uso:
  importar --tenant <slug> --mapeo <ruta> --fuente <nombre=ruta> [...opciones]

Argumentos:
  --tenant <slug>          Tenant destino (obligatorio)
  --mapeo <ruta>           JSON de mapeo encabezado → campo del modelo (obligatorio)
  --fuente <nombre=ruta>   Fuente CSV; repetible. Sin nombre usa el nombre del archivo
  --simular                Modo simulación: no escribe nada (es el modo por defecto)
  --aplicar                Modo aplicación: exige --resoluciones completo
  --resoluciones <ruta>    JSON con una resolución por cada id de conflicto del reporte
  --reporte <ruta>         Dónde escribir el reporte JSON (fuera del repo o data-local/)
  --ayuda                  Esta ayuda

Códigos de salida:
  0 éxito · 1 error inesperado · 2 argumentos/rutas/mapeo inválidos ·
  3 resoluciones incompletas (nada escrito) · 4 tenant inexistente · 5 fuente ilegible

Las rutas solo se aceptan fuera del repositorio o dentro de data-local/
(ignorada por git). El reporte nunca contiene valores personales.`;

type Argumentos = {
  tenant?: string;
  mapeo?: string;
  fuentes: FuenteEntrada[];
  modo: 'simular' | 'aplicar';
  resoluciones?: string;
  reporte?: string;
  ayuda: boolean;
};

export function parsearArgumentos(argv: string[]): Argumentos {
  const args: Argumentos = { fuentes: [], modo: 'simular', ayuda: false };
  for (let i = 0; i < argv.length; i++) {
    const actual = argv[i];
    const siguiente = () => argv[++i];
    switch (actual) {
      case '--ayuda':
      case '-h':
        args.ayuda = true;
        break;
      case '--tenant':
        args.tenant = siguiente();
        break;
      case '--mapeo':
        args.mapeo = siguiente();
        break;
      case '--fuente': {
        const crudo = siguiente() ?? '';
        const igual = crudo.indexOf('=');
        if (igual > 0) {
          args.fuentes.push({ nombre: crudo.slice(0, igual), ruta: crudo.slice(igual + 1) });
        } else {
          const nombre = basename(crudo).replace(/\.[^.]+$/, '');
          args.fuentes.push({ nombre, ruta: crudo });
        }
        break;
      }
      case '--simular':
        args.modo = 'simular';
        break;
      case '--aplicar':
        args.modo = 'aplicar';
        break;
      case '--resoluciones':
        args.resoluciones = siguiente();
        break;
      case '--reporte':
        args.reporte = siguiente();
        break;
      default:
        throw new Error(`Argumento desconocido: ${actual}`);
    }
  }
  return args;
}

async function main(): Promise<number> {
  let args: Argumentos;
  try {
    args = parsearArgumentos(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return SALIDA.parametrosInvalidos;
  }
  if (args.ayuda) {
    console.log(AYUDA);
    return SALIDA.exito;
  }
  if (!args.tenant || !args.mapeo || args.fuentes.length === 0) {
    console.error('Faltan argumentos obligatorios (--tenant, --mapeo, al menos una --fuente)');
    return SALIDA.parametrosInvalidos;
  }
  if (args.modo === 'aplicar' && !args.resoluciones) {
    console.error('El modo aplicar exige --resoluciones <ruta>');
    return SALIDA.parametrosInvalidos;
  }

  cargarEnvCli();
  const configuracion = validarConfiguracionOperacion(process.env);
  const driver = crearDriverBase(configuracion, configuracion.databaseUrlUnpooled);
  await driver.iniciar();
  try {
    // ADR 0020: primero las migraciones globales del control plane.
    await aplicarMigracionesGlobales(driver);
    // Después el tenant destino tiene que tener schema propio activo: la
    // provisión es idempotente y aplica las migraciones tenant pendientes.
    const destino = await driver.consultarComoAdministrador<{ id: string }>(
      'select id from public.tenants where slug = $1 and eliminado_en is null',
      [args.tenant],
    );
    if (destino.length === 0) {
      console.error('No existe un tenant con ese slug');
      return SALIDA.tenantInexistente;
    }
    await provisionarTenant(driver, destino[0].id);
    const resultado = await ejecutarImportacion({
      driver,
      tenantSlug: args.tenant,
      fuentes: args.fuentes,
      rutaMapeo: args.mapeo,
      modo: args.modo,
      rutaReporte: args.reporte,
      rutaResoluciones: args.resoluciones,
      raizRepo: process.cwd(),
      salida: (linea) => console.log(linea),
    });
    return resultado.codigo;
  } finally {
    await driver.cerrar();
  }
}

// Solo corre como programa principal, no cuando lo importan los tests.
if (require.main === module) {
  main()
    .then((codigo) => process.exit(codigo))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(SALIDA.errorInesperado);
    });
}
