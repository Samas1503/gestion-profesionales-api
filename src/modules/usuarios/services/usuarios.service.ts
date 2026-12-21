import { Inject, Injectable } from '@nestjs/common';
import { TransactionRunner } from '../../../database/transaction-runner';
import { Trx } from '../../../database/db-driver';
import { contextoRequest } from '../../../common/contexto/contexto-request';
import { ErrorDeDominio } from '../../../common/errors/error-de-dominio';
import { CursorService } from '../../../common/pagination/cursor.service';
import { Pagina } from '../../../common/pagination/pagina';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { AUTH_DRIVER, AuthDriver } from '../../auth/drivers/auth-driver';
import { UsuariosRepository } from '../repositories/usuarios.repository';
import { UsuarioListado } from '../entities/usuario-institucion.entity';

@Injectable()
export class UsuariosService {
  constructor(
    private readonly runner: TransactionRunner,
    private readonly repo: UsuariosRepository,
    private readonly auditoria: AuditoriaService,
    private readonly cursor: CursorService,
    @Inject(AUTH_DRIVER) private readonly auth: AuthDriver,
  ) {}

  /** Registro de una persona autenticada sin membresía: queda pendiente de validación. */
  async registrar(e: {
    tenantSlug: string;
    nombreVisible: string;
    email?: string;
  }): Promise<{ userId: string; estadoValidacion: 'pendiente' }> {
    const userId = contextoRequest.obtener()?.userIdAutenticado;
    if (!userId) throw new ErrorDeDominio('NO_AUTENTICADO');
    return this.runner.runSinTenant(async (trx) => {
      const tenantId = await this.repo.tenantIdPorSlug(trx, e.tenantSlug);
      if (!tenantId) throw new ErrorDeDominio('NO_ENCONTRADO', 'Tenant inexistente');
      const insertada = await this.repo.registrarUsuario(trx, {
        userId,
        authProveedor: this.auth.nombre,
        email: e.email ?? null,
        nombreVisible: e.nombreVisible,
        tenantId,
      });
      if (!insertada) throw new ErrorDeDominio('CONFLICTO', 'Ya estás registrado en este tenant');
      return { userId, estadoValidacion: 'pendiente' as const };
    });
  }

  async listar(e: {
    estadoValidacion?: 'pendiente' | 'validado' | 'rechazado';
    limite: number;
    cursor?: string;
  }): Promise<Pagina<UsuarioListado>> {
    return this.runner.runEnTenant(async (trx) => {
      const decodificado = e.cursor ? this.cursor.decodificar(e.cursor) : null;
      const filas = await this.repo.listar(trx, {
        estadoValidacion: e.estadoValidacion,
        limite: e.limite,
        cursor: decodificado,
      });
      const hayMas = filas.length > e.limite;
      const datos = hayMas ? filas.slice(0, e.limite) : filas;
      const ultima = datos[datos.length - 1];
      return {
        datos,
        siguienteCursor:
          hayMas && ultima ? this.cursor.codificar(ultima.nombreVisible, ultima.userId) : null,
      };
    });
  }

  async validar(
    userId: string,
    e: { resultado: 'validado' | 'rechazado'; motivo?: string },
  ): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(async (trx) => {
      const pertenencia = await this.repo.buscarUsuarioInstitucion(trx, userId);
      if (!pertenencia) throw new ErrorDeDominio('NO_ENCONTRADO');
      const rolActor = await this.rolValidador(trx, sesion.roles);
      await this.repo.insertarValidacion(trx, {
        userId,
        resultado: e.resultado,
        validadoPor: sesion.userId,
        validadoPorRol: rolActor,
        motivo: e.motivo ?? null,
      });
      await this.repo.actualizarEstadoValidacion(trx, {
        userId,
        resultado: e.resultado,
        validadoPor: sesion.userId,
      });
      if (e.resultado === 'validado') await this.repo.activarUsuario(trx, userId);
      await this.auditoria.registrar(trx, {
        accion: 'usuario.validar',
        recursoTipo: 'usuario',
        recursoId: userId,
        detalle: { resultado: e.resultado },
      });
    });
  }

  async asignarRol(userId: string, rol: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(async (trx) => {
      const pertenencia = await this.repo.buscarUsuarioInstitucion(trx, userId);
      if (!pertenencia) throw new ErrorDeDominio('NO_ENCONTRADO');
      await this.verificarEscalamiento(trx, userId, rol, sesion.userId, sesion.roles);
      if (await this.repo.membresiaVigente(trx, userId, rol))
        throw new ErrorDeDominio('CONFLICTO', 'El usuario ya tiene ese rol');
      await this.repo.insertarMembresia(trx, { userId, rol, otorgadoPor: sesion.userId });
      await this.auditoria.registrar(trx, {
        accion: 'usuario.asignar_rol',
        recursoTipo: 'usuario',
        recursoId: userId,
        detalle: { rol },
      });
    });
  }

  async quitarRol(userId: string, rol: string, motivo?: string): Promise<void> {
    const sesion = contextoRequest.requerirSesion();
    await this.runner.runEnTenant(
      async (trx) => {
        const pertenencia = await this.repo.buscarUsuarioInstitucion(trx, userId);
        if (!pertenencia) throw new ErrorDeDominio('NO_ENCONTRADO');
        await this.verificarEscalamiento(trx, userId, rol, sesion.userId, sesion.roles);
        const membresia = await this.repo.membresiaVigente(trx, userId, rol);
        if (!membresia) throw new ErrorDeDominio('NO_ENCONTRADO', 'El usuario no tiene ese rol');
        await this.repo.borrarMembresiaLogico(trx, {
          membresiaId: membresia.id,
          motivo: motivo ?? null,
          eliminadoPor: sesion.userId,
        });
        await this.auditoria.registrar(trx, {
          accion: 'usuario.asignar_rol',
          recursoTipo: 'usuario',
          recursoId: userId,
          detalle: { rol, operacion: 'quitar' },
        });
      },
      { verEliminados: true },
    );
  }

  /** Rol del actor que valida: el de mayor nivel entre los que habilitan validar. */
  private async rolValidador(trx: Trx, roles: readonly string[]): Promise<string> {
    const niveles = await this.repo.nivelesRoles(trx);
    const ordenados = roles
      .filter((r) => r === 'secretaria' || r === 'administrador_institucion')
      .sort(
        (a, b) =>
          (niveles.find((n) => n.codigo === b)?.nivel ?? 0) -
          (niveles.find((n) => n.codigo === a)?.nivel ?? 0),
      );
    // El endpoint ya exige usuario.validar; si esto falla hay una inconsistencia
    // de autorización y es mejor cerrar que persistir un rol inexistente.
    if (!ordenados[0]) throw new ErrorDeDominio('SIN_PERMISO');
    return ordenados[0];
  }

  /** No escalamiento: nadie asigna un rol de nivel >= a su nivel máximo, ni se asigna a sí mismo. */
  private async verificarEscalamiento(
    trx: Trx,
    userId: string,
    rol: string,
    actorId: string,
    rolesActor: readonly string[],
  ): Promise<void> {
    const niveles = await this.repo.nivelesRoles(trx);
    const destino = niveles.find((n) => n.codigo === rol);
    if (!destino || destino.ambito !== 'tenant')
      throw new ErrorDeDominio('REFERENCIA_INVALIDA', 'Rol inexistente o fuera del tenant');
    if (userId === actorId)
      throw new ErrorDeDominio('SIN_PERMISO', 'No podés asignarte roles a vos mismo');
    const nivelMaximoActor = Math.max(
      0,
      ...rolesActor.map((r) => niveles.find((n) => n.codigo === r)?.nivel ?? 0),
    );
    if (destino.nivel >= nivelMaximoActor)
      throw new ErrorDeDominio('SIN_PERMISO', 'No podés asignar un rol de tu nivel o superior');
  }
}
