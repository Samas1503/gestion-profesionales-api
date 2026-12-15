import { readFile } from 'node:fs/promises';
import { generarDocumentoMatriz } from '../../src/modules/permisos/generar-documento-matriz';
import { MATRIZ, ACTORES } from '../../src/modules/permisos/matriz';

describe('documento de la matriz', () => {
  it('docs/seguridad/matriz-roles-permisos.md coincide con la MATRIZ (regenerar con npm run docs:matriz)', async () => {
    const documento = await readFile('docs/seguridad/matriz-roles-permisos.md', 'utf8');
    expect(documento).toBe(generarDocumentoMatriz());
  });

  it('el público nunca tiene Sí salvo verificación, padrón, perfil/contenido público, reserva de turno y solicitud pública de matriculación', () => {
    const permitidos = [
      'verificacion.consultar',
      'padron.leer',
      'perfil_publico.leer',
      'contenido_publico.leer',
      'turno.crear',
      'solicitud_matriculacion.registrar',
    ];
    for (const fila of MATRIZ) {
      if (permitidos.includes(fila.permiso)) continue;
      expect(fila.alcances.publico).not.toBe('si');
    }
  });

  it('historia clínica y entradas: solo profesional propio; administrativos en No', () => {
    for (const fila of MATRIZ.filter(
      (f) => f.permiso.startsWith('historia.') || f.permiso.startsWith('entrada_historia.'),
    )) {
      if (!fila.permiso.endsWith('.eliminar')) expect(fila.alcances.profesional).toBe('propio');
      expect(fila.alcances.presidencia).toBe('no');
      expect(fila.alcances.secretaria).toBe('no');
      expect(fila.alcances.tesoreria).toBe('no');
      expect(fila.alcances.administrador_institucion).toBe('no');
    }
  });

  it('administrador_plataforma no tiene acceso a recursos de tenant fuera de la etapa 6', () => {
    for (const fila of MATRIZ.filter((f) => f.etapa !== 6)) {
      expect(fila.alcances.administrador_plataforma).toBe('no');
    }
  });

  it('la matriz cubre los 8 actores en cada fila', () => {
    for (const fila of MATRIZ)
      for (const actor of ACTORES) expect(fila.alcances[actor]).toBeDefined();
  });
});
