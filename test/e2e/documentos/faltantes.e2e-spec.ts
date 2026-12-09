import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { tokenDev } from '../../helpers';
import {
  crearAppDocumentos,
  PROF_A1,
  PROF_A2,
  PROF_A3,
  TIPO_IDENTIDAD,
  TIPO_TITULO,
} from './helpers-documentos';

type Clave = Parameters<typeof tokenDev>[0];

function como(clave: Clave) {
  return { Authorization: `Bearer ${tokenDev(clave)}` };
}

let app: INestApplication;
let cerrar: () => Promise<void>;

type FilaFaltante = {
  profesional: { id: string; nombreCompleto: string; matricula: string };
  tiposFaltantes: { id: string; codigo: string; nombre: string }[];
};

beforeAll(async () => {
  const prueba = await crearAppDocumentos();
  app = prueba.app;
  cerrar = prueba.cerrar;
});

afterAll(async () => {
  await cerrar();
});

async function faltantes(query = ''): Promise<FilaFaltante[]> {
  const res = await request(app.getHttpServer())
    .get(`/v1/documentos/faltantes${query}`)
    .set(como('tesoreria'))
    .expect(200);
  expect(res.headers['cache-control']).toContain('no-store');
  return res.body.datos;
}

/**
 * Escenario (tipos obligatorios: titulo e identidad; certificado no):
 * - A1: titulo presentado 2025; identidad faltante 2025 sin presentado.
 * - A2: titulo presentado 2025, titulo faltante 2024 (no cubierta); identidad 2025.
 * - A3: titulo presentado 2025 y titulo faltante 2025 (cubierta); identidad 2025.
 */
describe('HU-1.6: listado de faltantes (RN-1.4)', () => {
  it('sin filtros incluye a quien no presentó un obligatorio y a quien tiene faltante explícita no cubierta', async () => {
    const datos = await faltantes();
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));

    // A1: identidad nunca presentada.
    expect(porId.get(PROF_A1)?.tiposFaltantes.map((t) => t.codigo)).toEqual([
      'documento_identidad',
    ]);
    // A2: titulo presentado, pero la fila faltante de 2024 no la cubre el presentado de 2025.
    expect(porId.get(PROF_A2)?.tiposFaltantes.map((t) => t.codigo)).toEqual(['titulo']);
    // A3: la fila faltante 2025 está cubierta por el presentado del mismo año.
    expect(porId.has(PROF_A3)).toBe(false);

    // La ficha tiene la forma exacta: profesional {id,nombreCompleto,matricula}.
    const primera = datos[0];
    expect(Object.keys(primera.profesional).sort()).toEqual(['id', 'matricula', 'nombreCompleto']);
    expect(Object.keys(primera.tiposFaltantes[0]).sort()).toEqual(['codigo', 'id', 'nombre']);
  });

  it('el tipo no obligatorio nunca aparece como faltante', async () => {
    const datos = await faltantes('?anio=2024');
    for (const fila of datos) {
      for (const tipo of fila.tiposFaltantes)
        expect(tipo.codigo).not.toBe('certificado_antecedentes');
    }
  });

  it('con anio=2025 el presentado de ese año cubre y la faltante de otro año no cuenta', async () => {
    const datos = await faltantes('?anio=2025');
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));
    // A1 sigue sin identidad presentada en 2025.
    expect(porId.get(PROF_A1)?.tiposFaltantes.map((t) => t.id)).toEqual([TIPO_IDENTIDAD]);
    // A2 tiene titulo presentado en 2025; su faltante explícita es de 2024, fuera del filtro.
    expect(porId.has(PROF_A2)).toBe(false);
    expect(porId.has(PROF_A3)).toBe(false);
  });

  it('con anio=2026 un presentado de otro año no alcanza: todos aparecen', async () => {
    const datos = await faltantes('?anio=2026');
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));
    for (const id of [PROF_A1, PROF_A2, PROF_A3]) {
      expect(
        porId
          .get(id)
          ?.tiposFaltantes.map((t) => t.codigo)
          .sort(),
      ).toEqual(['documento_identidad', 'titulo']);
    }
  });

  it('HU-1.6 exacta: tesorería consulta anio=2026 y ve al matriculado con el tipo faltante', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/documentos/faltantes?anio=2026')
      .set(como('tesoreria'))
      .expect(200);
    const ana = res.body.datos.find(
      (f: FilaFaltante) => f.profesional.matricula === 'MP-0001',
    ) as FilaFaltante;
    expect(ana).toBeTruthy();
    expect(ana.tiposFaltantes.map((t) => t.id)).toContain(TIPO_TITULO);
  });

  it('filtra por tipoDocumentoId', async () => {
    const datos = await faltantes(`?tipoDocumentoId=${TIPO_TITULO}`);
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));
    expect(porId.has(PROF_A1)).toBe(false);
    expect(porId.get(PROF_A2)?.tiposFaltantes.map((t) => t.id)).toEqual([TIPO_TITULO]);
    expect(porId.has(PROF_A3)).toBe(false);
  });

  it('filtra por estadoHabilitacion', async () => {
    const datos = await faltantes('?anio=2026&estadoHabilitacion=pendiente');
    expect(datos.map((f) => f.profesional.id)).toEqual([PROF_A3]);
  });

  it('ordena por nombreCompleto y pagina con cursor', async () => {
    const res1 = await request(app.getHttpServer())
      .get('/v1/documentos/faltantes?anio=2026&limite=1')
      .set(como('secretaria'))
      .expect(200);
    expect(res1.body.datos).toHaveLength(1);
    expect(res1.body.datos[0].profesional.nombreCompleto).toBe('Ana Ejemplo');
    expect(res1.body.siguienteCursor).toBeTruthy();

    const res2 = await request(app.getHttpServer())
      .get(
        `/v1/documentos/faltantes?anio=2026&limite=1&cursor=${encodeURIComponent(res1.body.siguienteCursor)}`,
      )
      .set(como('secretaria'))
      .expect(200);
    expect(res2.body.datos[0].profesional.nombreCompleto).toBe('Bruno Ficticio');
  });

  it('anio fuera de rango responde 400', async () => {
    await request(app.getHttpServer())
      .get('/v1/documentos/faltantes?anio=1999')
      .set(como('tesoreria'))
      .expect(400);
  });
});
