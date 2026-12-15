import { mkdtempSync, readFileSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  escribirArchivoCredenciales,
  escribirArchivoCredencialesAsociados,
  parsearArgumentos,
  serializarCredenciales,
  serializarCredencialesAsociados,
} from './importar-usuarios';
import { generarContrasenaInicial } from '../modules/auth/services/contrasenas';

describe('parsearArgumentos', () => {
  it('parsea los modos y opciones', () => {
    const a = parsearArgumentos(['--tenant', 'colegio', '--csv', 'a.csv', '--salida', 'b.csv']);
    expect(a.tenant).toBe('colegio');
    expect(a.csv).toBe('a.csv');
    expect(a.salida).toBe('b.csv');
    expect(parsearArgumentos(['--admin', '--regenerar']).admin).toBe(true);
    expect(parsearArgumentos(['--admin', '--regenerar']).regenerar).toBe(true);
    expect(parsearArgumentos(['--pruebas', '--salida', 'b.csv']).pruebas).toBe(true);
  });

  it('parsea el modo asociados con su ruta', () => {
    const a = parsearArgumentos([
      '--tenant',
      't',
      '--asociados',
      'padron.csv',
      '--salida',
      's.csv',
    ]);
    expect(a.asociados).toBe('padron.csv');
    expect(a.salida).toBe('s.csv');
  });
});

describe('serializarCredencialesAsociados', () => {
  it('usa las columnas de la orden: apellido,nombres,matricula,username,contrasena_inicial', () => {
    const csv = serializarCredencialesAsociados([
      {
        apellido: 'Ejemplo Prueba',
        nombres: 'Juana Carmen',
        username: 'jejemplo',
        dni: '',
        contrasenaInicial: 'x',
        matricula: '123',
      },
    ]);
    expect(csv.split('\n')[0]).toBe('apellido,nombres,matricula,username,contrasena_inicial');
    const campos = csv.split('\n')[1].split(',');
    expect(campos).toHaveLength(5);
    expect(campos[2]).toBe('123');
    expect(campos[3]).toBe('jejemplo');
  });
});

describe('escribirArchivoCredencialesAsociados', () => {
  it('escribe con permisos 600 y hace merge por username conservando la matrícula', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cred-asoc-test-'));
    const ruta = join(dir, 'credenciales-asociados.csv');
    escribirArchivoCredencialesAsociados(ruta, [
      {
        apellido: 'A',
        nombres: 'N',
        username: 'ua',
        dni: '',
        contrasenaInicial: 'p1',
        matricula: '1',
      },
    ]);
    expect((statSync(ruta).mode & 0o777).toString(8)).toBe('600');
    escribirArchivoCredencialesAsociados(ruta, [
      {
        apellido: 'B',
        nombres: 'M',
        username: 'ub',
        dni: '',
        contrasenaInicial: 'p2',
        matricula: '2',
      },
    ]);
    let contenido = readFileSync(ruta, 'utf8');
    expect(contenido).toContain('ua');
    expect(contenido).toContain('ub');
    // Re-corrida del mismo username: reemplaza, no duplica, y conserva la matrícula mergeada.
    escribirArchivoCredencialesAsociados(ruta, [
      {
        apellido: 'A',
        nombres: 'N',
        username: 'ua',
        dni: '',
        contrasenaInicial: 'p3',
        matricula: '1',
      },
    ]);
    contenido = readFileSync(ruta, 'utf8');
    expect(contenido.match(/ua/g)).toHaveLength(1);
    expect(contenido).toContain('p3');
    expect(contenido).toContain('ub');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('serializarCredenciales', () => {
  it('escapa campos con coma o comillas', () => {
    const csv = serializarCredenciales([
      {
        apellido: 'Ejemplo Prueba',
        nombres: 'Juana, Carmen',
        username: 'jejemplo',
        dni: '11111111',
        contrasenaInicial: generarContrasenaInicial(),
      },
    ]);
    expect(csv).toContain('"Juana, Carmen"');
    expect(csv.split('\n')[0]).toBe('apellido,nombres,username,dni,contrasena_inicial');
  });
});

describe('escribirArchivoCredenciales', () => {
  it('escribe con permisos 600 y hace merge por username sin duplicar', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cred-test-'));
    const ruta = join(dir, 'credenciales.csv');
    escribirArchivoCredenciales(ruta, [
      { apellido: 'A', nombres: 'N', username: 'ua', dni: '1', contrasenaInicial: 'p1' },
    ]);
    expect((statSync(ruta).mode & 0o777).toString(8)).toBe('600');
    // Segunda corrida con otro usuario: conserva el anterior.
    escribirArchivoCredenciales(ruta, [
      { apellido: '', nombres: '', username: 'admin', dni: '', contrasenaInicial: 'p2' },
    ]);
    let contenido = readFileSync(ruta, 'utf8');
    expect(contenido).toContain('ua');
    expect(contenido).toContain('admin');
    // Re-corrida del mismo usuario: reemplaza, no duplica.
    escribirArchivoCredenciales(ruta, [
      { apellido: 'A', nombres: 'N', username: 'ua', dni: '1', contrasenaInicial: 'p3' },
    ]);
    contenido = readFileSync(ruta, 'utf8');
    expect(contenido.match(/ua/g)).toHaveLength(1);
    expect(contenido).toContain('p3');
    expect(contenido).toContain('admin');
    rmSync(dir, { recursive: true });
  });
});
