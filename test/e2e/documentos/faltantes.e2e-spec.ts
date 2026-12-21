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
  tiposFaltantes: {
    id: string;
    codigo: string;
    nombre: string;
    situacion: 'sin_presentar' | 'en_revision' | 'observado' | 'rechazado';
  }[];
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
 * - A1: titulo presentado en revisión; identidad nunca presentada.
 * - A2: titulo aprobado; identidad presentada en revisión.
 * - A3: titulo e identidad aprobados.
 */
describe('HU-1.6 actualizada: listado de obligatorios sin aprobar (RN-1.18)', () => {
  it('incluye todo obligatorio sin aprobado y distingue sin_presentar de en_revision', async () => {
    const datos = await faltantes();
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));

    expect(porId.get(PROF_A1)?.tiposFaltantes.map((t) => [t.codigo, t.situacion])).toEqual([
      ['documento_identidad', 'sin_presentar'],
      ['titulo', 'en_revision'],
    ]);
    expect(porId.get(PROF_A2)?.tiposFaltantes.map((t) => [t.codigo, t.situacion])).toEqual([
      ['documento_identidad', 'en_revision'],
    ]);
    expect(porId.has(PROF_A3)).toBe(false);

    const primera = datos[0];
    expect(Object.keys(primera.profesional).sort()).toEqual(['id', 'matricula', 'nombreCompleto']);
    expect(Object.keys(primera.tiposFaltantes[0]).sort()).toEqual([
      'codigo',
      'id',
      'nombre',
      'situacion',
    ]);
  });

  it('el tipo no obligatorio nunca aparece como faltante', async () => {
    const datos = await faltantes();
    for (const fila of datos) {
      for (const tipo of fila.tiposFaltantes) {
        expect(tipo.codigo).not.toBe('certificado_antecedentes');
      }
    }
  });

  it('la definición no depende del año y el filtro anio ya no forma parte del contrato', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/documentos/faltantes?anio=2025')
      .set(como('tesoreria'))
      .expect(400);
    expect(res.body.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('filtra por tipoDocumentoId', async () => {
    const datos = await faltantes(`?tipoDocumentoId=${TIPO_TITULO}`);
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));
    expect(porId.get(PROF_A1)?.tiposFaltantes.map((t) => t.id)).toEqual([TIPO_TITULO]);
    expect(porId.has(PROF_A2)).toBe(false);
    expect(porId.has(PROF_A3)).toBe(false);
  });

  it('filtra por identidad y muestra su situación', async () => {
    const datos = await faltantes(`?tipoDocumentoId=${TIPO_IDENTIDAD}`);
    const porId = new Map(datos.map((f) => [f.profesional.id, f]));
    expect(porId.get(PROF_A1)?.tiposFaltantes[0].situacion).toBe('sin_presentar');
    expect(porId.get(PROF_A2)?.tiposFaltantes[0].situacion).toBe('en_revision');
    expect(porId.has(PROF_A3)).toBe(false);
  });

  it('filtra por estadoHabilitacion', async () => {
    const datos = await faltantes('?estadoHabilitacion=pendiente');
    expect(datos.map((f) => f.profesional.id)).toEqual([]);
  });

  it('ordena por nombreCompleto y pagina con cursor', async () => {
    const res1 = await request(app.getHttpServer())
      .get('/v1/documentos/faltantes?limite=1')
      .set(como('secretaria'))
      .expect(200);
    expect(res1.body.datos).toHaveLength(1);
    expect(res1.body.datos[0].profesional.nombreCompleto).toBe('Ana Ejemplo');
    expect(res1.body.siguienteCursor).toBeTruthy();

    const res2 = await request(app.getHttpServer())
      .get(
        `/v1/documentos/faltantes?limite=1&cursor=${encodeURIComponent(res1.body.siguienteCursor)}`,
      )
      .set(como('secretaria'))
      .expect(200);
    expect(res2.body.datos[0].profesional.nombreCompleto).toBe('Bruno Ficticio');
  });
});
