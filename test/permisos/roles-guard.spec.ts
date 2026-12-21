import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { RequierePermiso } from '../../src/common/decorators/requiere-permiso.decorator';
import { Roles } from '../../src/common/decorators/roles.decorator';
import { Publico } from '../../src/common/decorators/publico.decorator';
import { SoloAutenticado } from '../../src/common/decorators/solo-autenticado.decorator';
import { contextoRequest, Sesion } from '../../src/common/contexto/contexto-request';
import { PermisosService } from '../../src/modules/permisos/permisos.service';
import { ErrorDeDominio } from '../../src/common/errors/error-de-dominio';

class ControladorDePrueba {
  sinDecorar(): void {}
  @RequierePermiso('usuario.leer')
  conPermiso(): void {}
  @RequierePermiso('historia.leer')
  conPermisoPropio(): void {}
  @Roles('secretaria')
  conRoles(): void {}
  @Publico()
  publica(): void {}
  @SoloAutenticado()
  soloAutenticado(): void {}
}

function contextoDe(handler: (...args: never[]) => void): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => ControladorDePrueba,
    switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
  } as unknown as ExecutionContext;
}

function sesionDePrueba(roles: string[]): Sesion {
  return {
    userId: '20000000-0000-4000-8000-000000000099',
    tenant: { id: '10000000-0000-4000-8000-000000000001', slug: 'demo', nombre: 'Demo' },
    roles: roles as Sesion['roles'],
    profesionalId: null,
  };
}

async function guardConFilas(
  filas: { rol: string; permiso: string; alcance: string }[],
): Promise<RolesGuard> {
  const runnerFalso = {
    runSinTenant: <T>(fn: (trx: { query: () => Promise<unknown[]> }) => Promise<T>) =>
      fn({ query: async () => filas }),
  };
  const servicio = new PermisosService(runnerFalso as never);
  await servicio.cargar();
  return new RolesGuard(new Reflector(), servicio);
}

const FILAS = [
  { rol: 'secretaria', permiso: 'usuario.leer', alcance: 'si' },
  { rol: 'profesional', permiso: 'historia.leer', alcance: 'propio' },
  { rol: 'tesoreria', permiso: 'usuario.leer', alcance: 'a_definir' },
];

describe('RolesGuard (deny by default)', () => {
  it('handler sin ningún decorador da 403 SIN_PERMISO aunque haya sesión', async () => {
    const guard = await guardConFilas(FILAS);
    expect(() =>
      contextoRequest.run({ requestId: 'r1', sesion: sesionDePrueba(['secretaria']) }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.sinDecorar)),
      ),
    ).toThrow(ErrorDeDominio);
  });

  it('@Publico pasa sin sesión', async () => {
    const guard = await guardConFilas(FILAS);
    expect(
      contextoRequest.run({ requestId: 'r1' }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.publica)),
      ),
    ).toBe(true);
  });

  it('@SoloAutenticado pasa con userIdAutenticado aunque no haya sesión', async () => {
    const guard = await guardConFilas(FILAS);
    expect(
      contextoRequest.run(
        { requestId: 'r1', userIdAutenticado: '20000000-0000-4000-8000-000000000016' },
        () => guard.canActivate(contextoDe(ControladorDePrueba.prototype.soloAutenticado)),
      ),
    ).toBe(true);
  });

  it('@SoloAutenticado sin userIdAutenticado da 403', async () => {
    const guard = await guardConFilas(FILAS);
    expect(() =>
      contextoRequest.run({ requestId: 'r1' }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.soloAutenticado)),
      ),
    ).toThrow(ErrorDeDominio);
  });

  it('@RequierePermiso permite al rol con el permiso y deja sesion.permisos con el alcance', async () => {
    const guard = await guardConFilas(FILAS);
    const sesion = sesionDePrueba(['secretaria']);
    const resultado = contextoRequest.run({ requestId: 'r1', sesion }, () =>
      guard.canActivate(contextoDe(ControladorDePrueba.prototype.conPermiso)),
    );
    expect(resultado).toBe(true);
    expect(sesion.permisos).toEqual([{ codigo: 'usuario.leer', alcance: 'si' }]);
  });

  it('@RequierePermiso deniega al rol sin el permiso', async () => {
    const guard = await guardConFilas(FILAS);
    expect(() =>
      contextoRequest.run({ requestId: 'r1', sesion: sesionDePrueba(['profesional']) }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.conPermiso)),
      ),
    ).toThrow(ErrorDeDominio);
  });

  it("el alcance 'a_definir' deniega", async () => {
    const guard = await guardConFilas(FILAS);
    expect(() =>
      contextoRequest.run({ requestId: 'r1', sesion: sesionDePrueba(['tesoreria']) }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.conPermiso)),
      ),
    ).toThrow(ErrorDeDominio);
  });

  it("el alcance 'propio' permite y se propaga como propio", async () => {
    const guard = await guardConFilas(FILAS);
    const sesion = sesionDePrueba(['profesional']);
    expect(
      contextoRequest.run({ requestId: 'r1', sesion }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.conPermisoPropio)),
      ),
    ).toBe(true);
    expect(sesion.permisos).toEqual([{ codigo: 'historia.leer', alcance: 'propio' }]);
  });

  it('@Roles sigue aplicando por compatibilidad', async () => {
    const guard = await guardConFilas(FILAS);
    expect(
      contextoRequest.run({ requestId: 'r1', sesion: sesionDePrueba(['secretaria']) }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.conRoles)),
      ),
    ).toBe(true);
    expect(() =>
      contextoRequest.run({ requestId: 'r1', sesion: sesionDePrueba(['paciente']) }, () =>
        guard.canActivate(contextoDe(ControladorDePrueba.prototype.conRoles)),
      ),
    ).toThrow(ErrorDeDominio);
  });
});
