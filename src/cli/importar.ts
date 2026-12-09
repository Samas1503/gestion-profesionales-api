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
import { validarConfiguracion } from '../config/validar-configuracion';
import { PgliteDriver } from '../database/drivers/pglite.driver';
import { aplicarMigraciones } from '../database/migraciones/runner';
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

  const configuracion = validarConfiguracion(process.env);
  if (configuracion.dbDriver !== 'pglite') {
    console.error('El importador de la fase 1 solo corre con el driver PGlite');
    return SALIDA.parametrosInvalidos;
  }
  const driver = new PgliteDriver(configuracion.pgliteDataDir);
  await driver.iniciar();
  try {
    await aplicarMigraciones(driver);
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
