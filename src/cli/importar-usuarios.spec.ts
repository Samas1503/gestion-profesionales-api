import { mkdtempSync, readFileSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  escribirArchivoCredenciales,
  parsearArgumentos,
  serializarCredenciales,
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
});

describe('serializarCredenciales', () => {
  it('escapa campos con coma o comillas', () => {
    const csv = serializarCredenciales([
      {
        apellido: 'Pardo Dávila',
        nombres: 'María, Consuelo',
        username: 'mpardo',
        dni: '27234567',
        contrasenaInicial: generarContrasenaInicial(),
      },
    ]);
    expect(csv).toContain('"María, Consuelo"');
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
