// Tests del importador CLI conciliado (HU-1.10, HU-1.11, RN-1.12, D11).
// Los fixtures son ficticios («Ana Ejemplo», MP-0001, DNI 00.000.001,
// @ejemplo.invalid) y se copian a un directorio temporario FUERA del repo
// antes de cada corrida, porque el importador rechaza rutas dentro del repo.
import { copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crearBaseDePrueba, insertarTenantFicticio } from '../helpers';
import { ejecutarImportacion, SALIDA } from '../../src/cli/importador/importador';
import type { PgliteDriver } from '../../src/database/drivers/pglite.driver';
import type { ReporteImportacion, Resolucion } from '../../src/cli/importador/modelo';

const RAIZ_REPO = resolve(__dirname, '..', '..');
const FIXTURES = join(__dirname, 'fixtures');
const TENANT = {
  id: '90000000-0000-4000-8000-0000000000aa',
  slug: 'colegio-ejemplo',
  nombre: 'Colegio Ejemplo',
};

const VALORES_PROHIBIDOS_EN_CONSOLA = [
  'Ana',
  'Beatriz',
  'Carlos',
  'Ejemplo;',
  'MP-0001',
  'MP-0002',
  'MP-0003',
  '00.000.001',
  'ana@ejemplo.invalid',
];

describe('importador CLI conciliado', () => {
  let driver: PgliteDriver;
  let cerrar: () => Promise<void>;
  let dir: string;
  let lineasConsola: string[];

  const salida = (linea: string) => {
    lineasConsola.push(linea);
  };

  async function prepararArchivos(): Promise<{
    fuenteA: string;
    fuenteB: string;
    mapeo: string;
    reporte: string;
    resoluciones: string;
  }> {
    const rutas = {
      fuenteA: join(dir, 'padron-a.csv'),
      fuenteB: join(dir, 'padron-b.csv'),
      mapeo: join(dir, 'mapeo.json'),
      reporte: join(dir, 'reporte.json'),
      resoluciones: join(dir, 'resoluciones.json'),
    };
    await copyFile(join(FIXTURES, 'padron-a.fixture.csv.txt'), rutas.fuenteA);
    await copyFile(join(FIXTURES, 'padron-b.fixture.csv.txt'), rutas.fuenteB);
    await copyFile(join(FIXTURES, 'mapeo.fixture.json'), rutas.mapeo);
    return rutas;
  }

  function opcionesBase(rutas: Awaited<ReturnType<typeof prepararArchivos>>) {
    return {
      driver,
      tenantSlug: TENANT.slug,
      fuentes: [
        { nombre: 'padron-a', ruta: rutas.fuenteA },
        { nombre: 'padron-b', ruta: rutas.fuenteB },
      ],
      rutaMapeo: rutas.mapeo,
      rutaReporte: rutas.reporte,
      raizRepo: RAIZ_REPO,
      salida,
    };
  }

  async function conteosEnBase() {
    const contar = async (tabla: string) => {
      const filas = await driver.consultarComoAdministrador<{ cantidad: string }>(
        `select count(*)::text as cantidad from public.${tabla}`,
      );
      return Number(filas[0].cantidad);
    };
    return {
      profesionales: await contar('profesionales'),
      documentos: await contar('documentos'),
      tiposDocumento: await contar('tipos_documento'),
      datosPersonales: await contar('profesionales_datos_personales'),
    };
  }

  beforeAll(async () => {
    const base = await crearBaseDePrueba();
    driver = base.driver;
    cerrar = base.cerrar;
    await insertarTenantFicticio(driver, TENANT);
  });

  afterAll(async () => {
    await cerrar();
  });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'importador-test-'));
    lineasConsola = [];
    await driver.ejecutarComoAdministrador(
      `delete from public.documentos;
       delete from public.profesionales_datos_personales;
       delete from public.profesionales;
       delete from public.tipos_documento;
       delete from public.auditoria;`,
    );
  });

  it('rechaza un mapeo con campo destino inexistente antes de leer el CSV', async () => {
    const rutas = await prepararArchivos();
    await writeFile(
      rutas.mapeo,
      JSON.stringify({ separador: ';', columnas: { 'Matrícula profesional': 'campoInventado' } }),
    );
    // La fuente no existe: si el código intentara leerla, fallaría distinto.
    const resultado = await ejecutarImportacion({
      ...opcionesBase(rutas),
      fuentes: [{ nombre: 'padron-a', ruta: join(dir, 'no-existe.csv') }],
      modo: 'simular',
    });
    expect(resultado.codigo).toBe(SALIDA.parametrosInvalidos);
    expect(lineasConsola.join('\n')).toContain('Mapeo inválido');
  });

  it('rechaza rutas dentro del repo fuera de data-local con salida distinta de 0', async () => {
    const rutas = await prepararArchivos();
    const resultado = await ejecutarImportacion({
      ...opcionesBase(rutas),
      fuentes: [{ nombre: 'padron-a', ruta: join(FIXTURES, 'padron-a.fixture.csv.txt') }],
      modo: 'simular',
    });
    expect(resultado.codigo).not.toBe(0);
    expect(lineasConsola.join('\n')).toContain('data-local');
  });

  it('simulación: sale 0, reporta conflictos y no cambia los conteos en base', async () => {
    const rutas = await prepararArchivos();
    const antes = await conteosEnBase();
    const resultado = await ejecutarImportacion({ ...opcionesBase(rutas), modo: 'simular' });
    expect(resultado.codigo).toBe(0);

    const reporte = JSON.parse(await readFile(rutas.reporte, 'utf8')) as ReporteImportacion;
    const tipos = reporte.conflictos.map((c) => c.tipo);
    expect(tipos).toContain('habilitacion_distinta');
    expect(tipos).toContain('matricula_repetida');
    expect(tipos).toContain('documento_contradictorio');
    expect(reporte.conteos.matriculas).toBe(3);
    expect(reporte.conteos.filasLeidas).toBe(5);

    // El reporte no lleva valores personales ni matrículas.
    const crudo = await readFile(rutas.reporte, 'utf8');
    for (const prohibido of [...VALORES_PROHIBIDOS_EN_CONSOLA, 'observacion uno']) {
      expect(crudo).not.toContain(prohibido);
    }

    expect(await conteosEnBase()).toEqual(antes);
  });

  it('aplicar con resoluciones incompletas: salida distinta de 0 y base sin cambio', async () => {
    const rutas = await prepararArchivos();
    const simulacion = await ejecutarImportacion({ ...opcionesBase(rutas), modo: 'simular' });
    const reporte = simulacion.reporte as ReporteImportacion;
    // Resuelve todos menos el último conflicto.
    const parciales: Record<string, Resolucion> = {};
    for (const conflicto of reporte.conflictos.slice(0, -1)) {
      parciales[conflicto.id] = { fuente: 'padron-a' };
    }
    await writeFile(rutas.resoluciones, JSON.stringify({ resoluciones: parciales }));

    const antes = await conteosEnBase();
    const resultado = await ejecutarImportacion({
      ...opcionesBase(rutas),
      modo: 'aplicar',
      rutaResoluciones: rutas.resoluciones,
    });
    expect(resultado.codigo).toBe(SALIDA.resolucionesIncompletas);
    expect(await conteosEnBase()).toEqual(antes);
  });

  it('aplicar con resoluciones completas: 0, conteos del reporte y auditoría legajo.importar', async () => {
    const rutas = await prepararArchivos();
    const simulacion = await ejecutarImportacion({ ...opcionesBase(rutas), modo: 'simular' });
    const reporteSimulacion = simulacion.reporte as ReporteImportacion;

    const completas: Record<string, Resolucion> = {};
    for (const conflicto of reporteSimulacion.conflictos) {
      completas[conflicto.id] =
        conflicto.tipo === 'matricula_repetida' ? { fila: 3 } : { fuente: 'padron-a' };
    }
    await writeFile(rutas.resoluciones, JSON.stringify({ resoluciones: completas }));

    const resultado = await ejecutarImportacion({
      ...opcionesBase(rutas),
      modo: 'aplicar',
      rutaResoluciones: rutas.resoluciones,
    });
    expect(resultado.codigo).toBe(0);

    const reporte = JSON.parse(await readFile(rutas.reporte, 'utf8')) as ReporteImportacion;
    expect(reporte.conteos.legajosInsertados).toBe(3);
    expect(reporte.conteos.documentosEscritos).toBe(3);
    expect(reporte.conteos.tiposDocumentoNuevos).toBe(1);

    // Los conteos en base coinciden con el reporte (HU-1.11).
    const enBase = await conteosEnBase();
    expect(enBase.profesionales).toBe(reporte.conteos.legajosInsertados);
    expect(enBase.documentos).toBe(reporte.conteos.documentosEscritos);
    expect(enBase.tiposDocumento).toBe(reporte.conteos.tiposDocumentoNuevos);

    // Auditoría de la importación con conteos (RN-1.14).
    const auditoria = await driver.consultarComoAdministrador<{
      accion: string;
      detalle: Record<string, number>;
    }>(`select accion, detalle from public.auditoria where accion = 'legajo.importar'`);
    expect(auditoria).toHaveLength(1);
    expect(auditoria[0].detalle.legajosInsertados).toBe(reporte.conteos.legajosInsertados);
  });

  it('columna no mapeada termina en profesionales.datos y los datos personales en su tabla', async () => {
    const rutas = await prepararArchivos();
    const simulacion = await ejecutarImportacion({ ...opcionesBase(rutas), modo: 'simular' });
    const completas: Record<string, Resolucion> = {};
    for (const conflicto of (simulacion.reporte as ReporteImportacion).conflictos) {
      completas[conflicto.id] =
        conflicto.tipo === 'matricula_repetida' ? { fila: 3 } : { fuente: 'padron-a' };
    }
    await writeFile(rutas.resoluciones, JSON.stringify({ resoluciones: completas }));
    await ejecutarImportacion({
      ...opcionesBase(rutas),
      modo: 'aplicar',
      rutaResoluciones: rutas.resoluciones,
    });

    const filas = await driver.consultarComoAdministrador<{
      datos: Record<string, unknown>;
      estado_habilitacion: string;
    }>(
      `select p.datos, p.estado_habilitacion from public.profesionales p
       join public.profesionales_datos_personales dp
         on dp.tenant_id = p.tenant_id and dp.profesional_id = p.id
       where dp.dni = '00.000.001'`,
    );
    expect(filas).toHaveLength(1);
    // La columna sin mapeo conserva el encabezado original como clave (RN-1.11)
    // y cada valor registra su fuente en datos._origen (RN-1.12).
    expect(filas[0].datos['Columna extra']).toBe('observacion uno');
    const origen = filas[0].datos._origen as Record<string, string>;
    expect(origen['Columna extra']).toBe('padron-a');
    expect(origen.estadoHabilitacion).toBe('padron-a');
    // La resolución eligió la fuente padron-a: habilitado.
    expect(filas[0].estado_habilitacion).toBe('habilitado');
  });

  it('la salida de consola no contiene nombres, DNI ni matrículas de los fixtures', async () => {
    const rutas = await prepararArchivos();
    await ejecutarImportacion({ ...opcionesBase(rutas), modo: 'simular' });
    const texto = lineasConsola.join('\n');
    for (const prohibido of VALORES_PROHIBIDOS_EN_CONSOLA) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it('tenant inexistente sale con código 4', async () => {
    const rutas = await prepararArchivos();
    const resultado = await ejecutarImportacion({
      ...opcionesBase(rutas),
      tenantSlug: 'no-existe',
      modo: 'simular',
    });
    expect(resultado.codigo).toBe(SALIDA.tenantInexistente);
  });
});
