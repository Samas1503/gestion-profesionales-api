// Importador CLI de usuarios iniciales: comisión directiva, administrador
// del sistema y padrón de matriculados.
//
// Uso:
//   node dist/cli/importar-usuarios.js --tenant <slug> --csv <ruta> --salida <ruta> [--regenerar]
//   node dist/cli/importar-usuarios.js --tenant <slug> --admin --salida <ruta> [--correo <correo>] [--regenerar]
//   node dist/cli/importar-usuarios.js --tenant <slug> --padron <ruta>
//   node dist/cli/importar-usuarios.js --tenant <slug> --pruebas --salida <ruta> [--regenerar]
//
// Códigos de salida:
//   0 éxito · 1 error inesperado · 2 argumentos o rutas inválidos ·
//   4 tenant inexistente o no provisionado · 5 fuente ilegible · 6 filas con error
//
// La consola solo muestra conteos: nunca nombres, DNI, usernames ni
// contraseñas. Las contraseñas iniciales se escriben SOLO en el archivo de
// --salida (permisos 600, fuera del repo o en data-local/), con merge por
// username: re-correr no duplica filas ni pierde las de corridas anteriores.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { validarConfiguracionOperacion } from '../config/validar-configuracion';
import { cargarEnvCli } from './cargar-env';
import { crearDriverBase } from '../database/crear-driver';
import { parsearCsv } from './importador/csv';
import { validarRutaImportador, ErrorDeRuta } from './importador/rutas';
import { sinTildes } from '../modules/auth/services/identificadores';
import {
  importarAdmin,
  importarAsociados,
  importarMiembros,
  importarPadron,
  importarPruebas,
  FilaPadron,
  ResultadoParcial,
} from './usuarios-iniciales/importador';
import { CredencialGenerada, FilaMiembro } from './usuarios-iniciales/modelo';
import { isAbsolute, resolve, sep } from 'node:path';

const AYUDA = `Importador de usuarios iniciales (sin datos personales en consola)

Uso:
  importar-usuarios --tenant <slug> --csv <ruta> --salida <ruta> [--regenerar]
  importar-usuarios --tenant <slug> --admin --salida <ruta> [--correo <correo>] [--regenerar]
  importar-usuarios --tenant <slug> --padron <ruta>
  importar-usuarios --tenant <slug> --asociados <ruta> --salida <ruta>
  importar-usuarios --tenant <slug> --pruebas --salida <ruta> [--regenerar]

Argumentos:
  --tenant <slug>   Tenant destino (obligatorio, tiene que estar provisionado)
  --csv <ruta>      CSV de la comisión: dni,apellido,nombres,titulo,matricula,cargo,domicilio,telefono
  --padron <ruta>   CSV del padrón (sin cuenta de acceso): titulo,apellido,nombres,matricula,domicilio,telefono
  --asociados <ruta> CSV del padrón para crear las cuentas que falten (DNI null, rol profesional,
                     vínculo al legajo existente por matrícula; omite las que ya tienen cuenta)
  --admin           Crea el usuario administrador del sistema (username admin)
  --pruebas         Crea las cuentas ficticias de demostración (prueba.profesional, prueba.paciente)
  --salida <ruta>   Archivo de credenciales iniciales (permisos 600; obligatorio con --csv, --admin, --asociados o --pruebas)
  --correo <correo> Correo opcional del usuario admin
  --regenerar       Regenera la contraseña de usuarios existentes (por defecto no se pisa; no aplica a --asociados ni --padron)
  --ayuda           Esta ayuda

Códigos de salida:
  0 éxito · 1 error inesperado · 2 argumentos/rutas inválidos ·
  4 tenant inexistente · 5 fuente ilegible · 6 hubo filas con error

El CSV de entrada se acepta fuera del repo, en data-local/ o en scripts/
(el ejemplo ficticio). La salida solo fuera del repo o en data-local/.
Las contraseñas iniciales van ÚNICAMENTE al archivo de salida.`;

type Argumentos = {
  tenant?: string;
  csv?: string;
  padron?: string;
  asociados?: string;
  admin: boolean;
  pruebas: boolean;
  salida?: string;
  correo?: string;
  regenerar: boolean;
  ayuda: boolean;
};

export function parsearArgumentos(argv: string[]): Argumentos {
  const args: Argumentos = { admin: false, pruebas: false, regenerar: false, ayuda: false };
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
      case '--csv':
        args.csv = siguiente();
        break;
      case '--padron':
        args.padron = siguiente();
        break;
      case '--asociados':
        args.asociados = siguiente();
        break;
      case '--admin':
        args.admin = true;
        break;
      case '--pruebas':
        args.pruebas = true;
        break;
      case '--salida':
        args.salida = siguiente();
        break;
      case '--correo':
        args.correo = siguiente();
        break;
      case '--regenerar':
        args.regenerar = true;
        break;
      default:
        throw new Error(`Argumento desconocido: ${actual}`);
    }
  }
  return args;
}

function normalizarEncabezado(celda: string): string {
  return sinTildes(celda).toLowerCase().trim().replace(/\s+/g, '_');
}

/** Índice de columnas por encabezado normalizado. -1 si falta. */
function indicesDeColumnas(encabezado: string[], nombres: string[]): Record<string, number> {
  const normalizado = encabezado.map(normalizarEncabezado);
  const salida: Record<string, number> = {};
  for (const nombre of nombres) salida[nombre] = normalizado.indexOf(nombre);
  return salida;
}

function celda(fila: string[], indice: number): string {
  return indice >= 0 ? (fila[indice] ?? '').trim() : '';
}

function leerMiembros(contenido: string): FilaMiembro[] {
  const filas = parsearCsv(contenido, ',');
  if (filas.length < 2) return [];
  const idx = indicesDeColumnas(filas[0], [
    'dni',
    'apellido',
    'nombres',
    'titulo',
    'matricula',
    'cargo',
    'domicilio',
    'telefono',
  ]);
  return filas
    .slice(1)
    .filter((f) => f.some((c) => c.trim() !== ''))
    .map((f) => ({
      dni: celda(f, idx.dni),
      apellido: celda(f, idx.apellido),
      nombres: celda(f, idx.nombres),
      titulo: celda(f, idx.titulo),
      matricula: celda(f, idx.matricula),
      cargo: celda(f, idx.cargo),
      domicilio: celda(f, idx.domicilio),
      telefono: celda(f, idx.telefono),
    }));
}

function leerPadron(contenido: string): FilaPadron[] {
  const filas = parsearCsv(contenido, ',');
  if (filas.length < 2) return [];
  const idx = indicesDeColumnas(filas[0], [
    'titulo',
    'apellido',
    'nombres',
    'matricula',
    'domicilio',
    'telefono',
  ]);
  return filas
    .slice(1)
    .filter((f) => f.some((c) => c.trim() !== ''))
    .map((f) => ({
      titulo: celda(f, idx.titulo),
      apellido: celda(f, idx.apellido),
      nombres: celda(f, idx.nombres),
      matricula: celda(f, idx.matricula),
      domicilio: celda(f, idx.domicilio),
      telefono: celda(f, idx.telefono),
    }));
}

/** Escape CSV mínimo RFC 4180: comillas si hay coma, comilla o salto. */
function campoCsv(valor: string): string {
  if (/[",\n\r]/.test(valor)) return `"${valor.replace(/"/g, '""')}"`;
  return valor;
}

export function serializarCredenciales(credenciales: CredencialGenerada[]): string {
  const lineas = ['apellido,nombres,username,dni,contrasena_inicial'];
  for (const c of credenciales) {
    lineas.push(
      [c.apellido, c.nombres, c.username, c.dni, c.contrasenaInicial].map(campoCsv).join(','),
    );
  }
  return lineas.join('\n') + '\n';
}

/**
 * Escribe el archivo de credenciales con permisos 600. Si ya existe, hace
 * merge por username: las filas nuevas reemplazan a las del mismo username
 * y se conservan las de corridas anteriores. Nunca imprime el contenido.
 */
export function escribirArchivoCredenciales(ruta: string, nuevas: CredencialGenerada[]): void {
  const anteriores: CredencialGenerada[] = [];
  if (existsSync(ruta)) {
    const filas = parsearCsv(readFileSync(ruta, 'utf8'), ',');
    const idx = indicesDeColumnas(filas[0] ?? [], [
      'apellido',
      'nombres',
      'username',
      'dni',
      'contrasena_inicial',
    ]);
    for (const f of filas.slice(1)) {
      if (!f.some((c) => c.trim() !== '')) continue;
      anteriores.push({
        apellido: celda(f, idx.apellido),
        nombres: celda(f, idx.nombres),
        username: celda(f, idx.username),
        dni: celda(f, idx.dni),
        contrasenaInicial: celda(f, idx.contrasena_inicial),
      });
    }
  }
  const usernamesNuevos = new Set(nuevas.map((c) => c.username));
  const conservadas = anteriores.filter((c) => !usernamesNuevos.has(c.username));
  writeFileSync(ruta, serializarCredenciales([...conservadas, ...nuevas]), { mode: 0o600 });
  chmodSync(ruta, 0o600);
}

/** Formato de la orden 15/12: apellido,nombres,matricula,username,contrasena_inicial. */
export function serializarCredencialesAsociados(credenciales: CredencialGenerada[]): string {
  const lineas = ['apellido,nombres,matricula,username,contrasena_inicial'];
  for (const c of credenciales) {
    lineas.push(
      [c.apellido, c.nombres, c.matricula ?? '', c.username, c.contrasenaInicial]
        .map(campoCsv)
        .join(','),
    );
  }
  return lineas.join('\n') + '\n';
}

/**
 * Igual que escribirArchivoCredenciales pero con las columnas del archivo
 * de asociados (matrícula en lugar de DNI). Merge por username, modo 600.
 */
export function escribirArchivoCredencialesAsociados(
  ruta: string,
  nuevas: CredencialGenerada[],
): void {
  const anteriores: CredencialGenerada[] = [];
  if (existsSync(ruta)) {
    const filas = parsearCsv(readFileSync(ruta, 'utf8'), ',');
    const idx = indicesDeColumnas(filas[0] ?? [], [
      'apellido',
      'nombres',
      'matricula',
      'username',
      'contrasena_inicial',
    ]);
    for (const f of filas.slice(1)) {
      if (!f.some((c) => c.trim() !== '')) continue;
      anteriores.push({
        apellido: celda(f, idx.apellido),
        nombres: celda(f, idx.nombres),
        username: celda(f, idx.username),
        dni: '',
        contrasenaInicial: celda(f, idx.contrasena_inicial),
        matricula: celda(f, idx.matricula),
      });
    }
  }
  const usernamesNuevos = new Set(nuevas.map((c) => c.username));
  const conservadas = anteriores.filter((c) => !usernamesNuevos.has(c.username));
  writeFileSync(ruta, serializarCredencialesAsociados([...conservadas, ...nuevas]), {
    mode: 0o600,
  });
  chmodSync(ruta, 0o600);
}

/** Entrada: fuera del repo, en data-local/ o en scripts/ (ejemplo ficticio). */
function validarRutaEntrada(ruta: string, raizRepo: string): string {
  const absoluta = isAbsolute(ruta) ? ruta : resolve(raizRepo, ruta);
  const raiz = resolve(raizRepo);
  if (!absoluta.startsWith(raiz + sep)) return absoluta;
  if (absoluta.startsWith(resolve(raiz, 'scripts') + sep)) return absoluta;
  return validarRutaImportador(ruta, raizRepo);
}

async function main(): Promise<void> {
  cargarEnvCli();
  let args: Argumentos;
  try {
    args = parsearArgumentos(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.log(AYUDA);
    process.exit(2);
  }
  if (args.ayuda) {
    console.log(AYUDA);
    return;
  }
  const raizRepo = resolve(__dirname, '..', '..');
  const modos = [
    args.csv ? 'csv' : null,
    args.padron ? 'padron' : null,
    args.asociados ? 'asociados' : null,
    args.admin ? 'admin' : null,
    args.pruebas ? 'pruebas' : null,
  ].filter(Boolean);
  if (!args.tenant || modos.length !== 1) {
    console.error(
      'Falta --tenant o hay que elegir exactamente un modo: --csv, --padron, --asociados, --admin o --pruebas',
    );
    process.exit(2);
  }
  if ((args.csv || args.admin || args.pruebas || args.asociados) && !args.salida) {
    console.error(
      '--salida es obligatoria con --csv, --admin, --asociados o --pruebas: ahí van las contraseñas iniciales',
    );
    process.exit(2);
  }
  if ((args.asociados || args.padron) && args.regenerar) {
    console.error('--regenerar no aplica a --asociados ni --padron');
    process.exit(2);
  }

  let rutaEntrada: string | undefined;
  let rutaSalida: string | undefined;
  try {
    if (args.csv) rutaEntrada = validarRutaEntrada(args.csv, raizRepo);
    if (args.padron) rutaEntrada = validarRutaEntrada(args.padron, raizRepo);
    if (args.asociados) rutaEntrada = validarRutaEntrada(args.asociados, raizRepo);
    if (args.salida) rutaSalida = validarRutaImportador(args.salida, raizRepo);
  } catch (error) {
    if (error instanceof ErrorDeRuta) {
      console.error(error.message);
      process.exit(2);
    }
    throw error;
  }

  let contenido: string | undefined;
  if (rutaEntrada) {
    try {
      contenido = readFileSync(rutaEntrada, 'utf8');
    } catch {
      console.error('No se pudo leer el archivo de entrada');
      process.exit(5);
    }
  }

  const c = validarConfiguracionOperacion(process.env);
  const driver = crearDriverBase(c, c.databaseUrlUnpooled);
  await driver.iniciar();
  try {
    let resultado: ResultadoParcial;
    if (args.admin) {
      resultado = await importarAdmin({
        driver,
        tenantSlug: args.tenant,
        correo: args.correo ?? null,
        regenerar: args.regenerar,
      });
    } else if (args.pruebas) {
      resultado = await importarPruebas({
        driver,
        tenantSlug: args.tenant,
        regenerar: args.regenerar,
      });
    } else if (args.padron) {
      resultado = await importarPadron({
        driver,
        tenantSlug: args.tenant,
        filas: leerPadron(contenido ?? ''),
      });
    } else if (args.asociados) {
      resultado = await importarAsociados({
        driver,
        tenantSlug: args.tenant,
        filas: leerPadron(contenido ?? ''),
      });
    } else {
      resultado = await importarMiembros({
        driver,
        tenantSlug: args.tenant,
        filas: leerMiembros(contenido ?? ''),
        regenerar: args.regenerar,
      });
    }

    if (resultado.errores.includes('No existe un tenant activo con ese slug')) {
      console.error('No existe un tenant activo con ese slug');
      process.exit(4);
    }

    if (resultado.credenciales.length > 0 && rutaSalida) {
      if (args.asociados) {
        escribirArchivoCredencialesAsociados(rutaSalida, resultado.credenciales);
      } else {
        escribirArchivoCredenciales(rutaSalida, resultado.credenciales);
      }
    }

    const t = resultado.conteos;
    console.log(
      `Filas leídas: ${t.filasLeidas} · creados: ${t.usuariosCreados} · ` +
        `actualizados: ${t.usuariosActualizados} · legajos: ${t.legajosVinculados} · ` +
        `contraseñas generadas: ${t.contrasenasGeneradas} · omitidos: ${t.omitidos} · ` +
        `filas con error: ${t.filasConError}`,
    );
    for (const linea of resultado.errores) console.error(linea);
    if (t.filasConError > 0) process.exit(6);
  } finally {
    await driver.cerrar();
  }
}

// Solo corre como programa; al importarlo un test no arranca.
if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
