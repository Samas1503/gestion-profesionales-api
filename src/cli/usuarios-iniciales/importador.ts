/**
 * Núcleo del importador de usuarios iniciales, inyectable para tests.
 *
 * Tres cargas:
 * - miembros de la comisión directiva (CSV con dni): usuario con acceso por
 *   contraseña, membresía según el cargo y legajo vinculado;
 * - el usuario administrador del sistema (--admin): sin DNI ni legajo;
 * - el padrón de matriculados (CSV sin dni): solo legajo, SIN cuenta de
 *   acceso (las cuentas se crean cuando haya DNI).
 *
 * Idempotente: la clave de conciliación del usuario es el DNI; la del
 * legajo, la matrícula dentro del tenant. Re-correr actualiza datos y no
 * pisa una contraseña ya cambiada ni regenera la de un existente salvo que
 * se pida con --regenerar.
 *
 * La consola solo muestra conteos y números de fila: nunca nombres, DNI,
 * usernames ni contraseñas. Las contraseñas iniciales van únicamente al
 * archivo de salida (permisos 600).
 */
import { randomUUID } from 'node:crypto';
import { DbDriverAdministrador } from '../../database/db-driver';
import { hashContrasena, generarContrasenaInicial } from '../../modules/auth/services/contrasenas';
import { candidatosUsername, normalizarDni } from '../../modules/auth/services/identificadores';
import { rolPorCargo, RolDeMiembro } from './cargos';
import { conteosVacios, ConteosUsuarios, CredencialGenerada, FilaMiembro } from './modelo';

export type DriverImportacion = Pick<
  DbDriverAdministrador,
  'consultarComoAdministrador' | 'transaccion'
>;

export type ResultadoParcial = {
  conteos: ConteosUsuarios;
  credenciales: CredencialGenerada[];
  errores: string[];
};

type TenantFila = {
  id: string;
  schema_nombre: string | null;
  estado_provisionamiento: string | null;
};

async function tenantPorSlug(
  driver: DriverImportacion,
  slug: string,
): Promise<{ id: string } | null> {
  const filas = await driver.consultarComoAdministrador<TenantFila>(
    'select id, schema_nombre, estado_provisionamiento from public.tenants where slug = $1 and eliminado_en is null',
    [slug],
  );
  const tenant = filas[0];
  if (!tenant) return null;
  if (!tenant.schema_nombre || tenant.estado_provisionamiento !== 'activo') return null;
  return { id: tenant.id };
}

async function buscarUsuarioPorDni(
  driver: DriverImportacion,
  dni: string,
): Promise<{ id: string } | null> {
  const filas = await driver.consultarComoAdministrador<{ id: string }>(
    'select id from public.usuarios where dni = $1 and eliminado_en is null',
    [dni],
  );
  return filas[0] ?? null;
}

async function buscarUsuarioPorUsername(
  driver: DriverImportacion,
  username: string,
): Promise<{ id: string } | null> {
  const filas = await driver.consultarComoAdministrador<{ id: string }>(
    'select id from public.usuarios where username = $1 and eliminado_en is null',
    [username],
  );
  return filas[0] ?? null;
}

/**
 * Username único según la regla del 15/12 07:25: se prueban los candidatos
 * en orden (base; luego iniciales de los dos nombres o dos letras del
 * primero + apellido) y el sufijo numérico es el último recurso, aplicado
 * sobre el último candidato. Nunca renombra al que ya tenía el username:
 * solo busca uno libre para el nuevo.
 */
export async function usernameUnico(
  driver: DriverImportacion,
  candidatos: string[],
): Promise<string> {
  if (!candidatos.length) throw new Error('no se pudo generar el username');
  for (const candidato of candidatos) {
    const existente = await buscarUsuarioPorUsername(driver, candidato);
    if (!existente) return candidato;
  }
  const ultimo = candidatos[candidatos.length - 1];
  for (let sufijo = 2; sufijo < 102; sufijo += 1) {
    const candidato = `${ultimo}${sufijo}`;
    const existente = await buscarUsuarioPorUsername(driver, candidato);
    if (!existente) return candidato;
  }
  throw new Error('No se pudo generar un username único después de 100 intentos');
}

async function insertarUsuarioConAcceso(
  driver: DriverImportacion,
  e: {
    nombreVisible: string;
    username: string;
    dni: string | null;
    correo: string | null;
    passwordHash: string;
    esPrueba?: boolean;
  },
): Promise<string> {
  const id = randomUUID();
  await driver.consultarComoAdministrador(
    `insert into public.usuarios
       (id, auth_proveedor, email, nombre_visible, estado, username, dni, password_hash,
        password_actualizada_en, debe_ofrecer_cambio, es_prueba)
     values ($1, 'propio', $2, $3, 'activo', $4, $5, $6, now(), true, $7)`,
    [id, e.correo, e.nombreVisible, e.username, e.dni, e.passwordHash, e.esPrueba === true],
  );
  return id;
}

async function asegurarPertenenciaYMembresia(
  driver: DriverImportacion,
  tenantId: string,
  userId: string,
  rol: string,
): Promise<void> {
  await driver.consultarComoAdministrador(
    `insert into public.usuario_institucion (tenant_id, user_id, estado_validacion, validado_en)
     values ($1, $2, 'validado', now())
     on conflict (tenant_id, user_id) do update
       set estado_validacion = 'validado', validado_en = coalesce(usuario_institucion.validado_en, now())
       where usuario_institucion.estado_validacion <> 'validado'`,
    [tenantId, userId],
  );
  await driver.consultarComoAdministrador(
    `insert into public.membresias (tenant_id, user_id, rol)
     values ($1, $2, $3)
     on conflict do nothing`,
    [tenantId, userId, rol],
  );
}

/**
 * Lee el legajo por matrícula dentro del tenant: id y usuario vinculado.
 * Corre en una transacción de tenant con rol `sistema`, como upsertLegajo.
 */
async function buscarLegajoPorMatricula(
  driver: DriverImportacion,
  tenantId: string,
  matricula: string,
): Promise<{ id: string; userId: string | null } | null> {
  return driver.transaccion(
    { tenantId, userId: null, roles: ['sistema'], profesionalId: null },
    async (trx) => {
      const filas = await trx.query<{ id: string; user_id: string | null }>(
        `select id, user_id from profesionales
         where tenant_id = $1 and matricula = $2 and eliminado_en is null`,
        [tenantId, matricula],
      );
      const legajo = filas[0];
      if (!legajo) return null;
      return { id: legajo.id, userId: legajo.user_id };
    },
  );
}

/**
 * Upsert del legajo por matrícula vigente dentro del tenant y del registro
 * de datos personales, con el enlace al usuario. Corre en una transacción
 * de tenant con el rol de contexto `sistema`, como el importador de legajos.
 * Devuelve true si el legajo quedó escrito.
 */
async function upsertLegajo(
  driver: DriverImportacion,
  e: {
    tenantId: string;
    userId: string | null;
    matricula: string;
    apellido: string;
    nombres: string;
    titulo: string;
    cargo: string;
    dni: string | null;
    domicilio: string;
    telefono: string;
    esPrueba?: boolean;
  },
): Promise<boolean> {
  const nombreCompleto = `${e.apellido}, ${e.nombres}`.replace(/^, |, $/g, '');
  const datos: Record<string, unknown> = {};
  if (e.titulo) datos.titulo = e.titulo;
  if (e.cargo) datos.cargo = e.cargo;
  return driver.transaccion(
    { tenantId: e.tenantId, userId: null, roles: ['sistema'], profesionalId: null },
    async (trx) => {
      const vigentes = await trx.query<{ id: string }>(
        `select id from profesionales
         where tenant_id = $1 and matricula = $2 and eliminado_en is null`,
        [e.tenantId, e.matricula],
      );
      let profesionalId: string;
      if (vigentes.length > 0) {
        profesionalId = vigentes[0].id;
        await trx.query(
          `update profesionales
           set nombre_completo = $3, nombre = $4, apellido = $5,
               datos = profesionales.datos || $6::jsonb,
               user_id = coalesce(user_id, $7),
               es_prueba = profesionales.es_prueba or $8
           where tenant_id = $1 and id = $2`,
          [
            e.tenantId,
            profesionalId,
            nombreCompleto,
            e.nombres,
            e.apellido,
            JSON.stringify(datos),
            e.userId,
            e.esPrueba === true,
          ],
        );
      } else {
        profesionalId = randomUUID();
        await trx.query(
          `insert into profesionales
             (id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos, nombre, apellido, es_prueba)
           values ($1, $2, $3, $4, $5, 'habilitado', $6::jsonb, $7, $8, $9)`,
          [
            profesionalId,
            e.tenantId,
            e.userId,
            nombreCompleto,
            e.matricula,
            JSON.stringify(datos),
            e.nombres,
            e.apellido,
            e.esPrueba === true,
          ],
        );
      }
      await trx.query(
        `insert into profesionales_datos_personales
           (tenant_id, profesional_id, dni, domicilio, telefono)
         values ($1, $2, $3, $4, $5)
         on conflict (tenant_id, profesional_id) do update
           set dni = coalesce(excluded.dni, profesionales_datos_personales.dni),
               domicilio = coalesce(excluded.domicilio, profesionales_datos_personales.domicilio),
               telefono = coalesce(excluded.telefono, profesionales_datos_personales.telefono)`,
        [e.tenantId, profesionalId, e.dni, e.domicilio || null, e.telefono || null],
      );
      return true;
    },
  );
}

export type OpcionesMiembros = {
  driver: DriverImportacion;
  tenantSlug: string;
  filas: FilaMiembro[];
  regenerar: boolean;
};

/**
 * Carga de miembros de la comisión. Una fila con error no frena las demás:
 * queda contada y el detalle (sin datos personales) en `errores`.
 */
export async function importarMiembros(opciones: OpcionesMiembros): Promise<ResultadoParcial> {
  const { driver } = opciones;
  const resultado: ResultadoParcial = {
    conteos: conteosVacios(),
    credenciales: [],
    errores: [],
  };
  const tenant = await tenantPorSlug(driver, opciones.tenantSlug);
  if (!tenant) {
    resultado.errores.push('No existe un tenant activo con ese slug');
    return resultado;
  }

  for (const [indice, fila] of opciones.filas.entries()) {
    const numeroFila = indice + 2; // fila 1 es el encabezado
    resultado.conteos.filasLeidas += 1;
    try {
      const dni = normalizarDni(fila.dni);
      if (!/^[0-9]{7,8}$/.test(dni)) throw new Error('dni inválido');
      if (!fila.apellido.trim() || !fila.nombres.trim()) throw new Error('sin apellido o nombres');
      if (!fila.matricula.trim()) throw new Error('sin matrícula');

      const rol: RolDeMiembro = rolPorCargo(fila.cargo);
      const existente = await buscarUsuarioPorDni(driver, dni);
      let userId: string;

      if (existente) {
        userId = existente.id;
        resultado.conteos.usuariosActualizados += 1;
        if (opciones.regenerar) {
          const contrasena = generarContrasenaInicial();
          const hash = await hashContrasena(contrasena);
          await driver.consultarComoAdministrador(
            `update public.usuarios
             set password_hash = $2, password_actualizada_en = now(), debe_ofrecer_cambio = true,
                 intentos_fallidos = 0, bloqueado_hasta = null, updated_at = now()
             where id = $1`,
            [userId, hash],
          );
          const u = await driver.consultarComoAdministrador<{ username: string }>(
            'select username from public.usuarios where id = $1',
            [userId],
          );
          resultado.credenciales.push({
            apellido: fila.apellido.trim(),
            nombres: fila.nombres.trim(),
            username: u[0]?.username ?? '',
            dni,
            contrasenaInicial: contrasena,
          });
          resultado.conteos.contrasenasGeneradas += 1;
        }
      } else {
        const username = await usernameUnico(
          driver,
          candidatosUsername(fila.nombres, fila.apellido),
        );
        const contrasena = generarContrasenaInicial();
        const hash = await hashContrasena(contrasena);
        userId = await insertarUsuarioConAcceso(driver, {
          nombreVisible: `${fila.nombres.trim()} ${fila.apellido.trim()}`,
          username,
          dni,
          correo: null,
          passwordHash: hash,
        });
        resultado.credenciales.push({
          apellido: fila.apellido.trim(),
          nombres: fila.nombres.trim(),
          username,
          dni,
          contrasenaInicial: contrasena,
        });
        resultado.conteos.usuariosCreados += 1;
        resultado.conteos.contrasenasGeneradas += 1;
      }

      await asegurarPertenenciaYMembresia(driver, tenant.id, userId, rol);
      const escrito = await upsertLegajo(driver, {
        tenantId: tenant.id,
        userId,
        matricula: fila.matricula.trim(),
        apellido: fila.apellido.trim(),
        nombres: fila.nombres.trim(),
        titulo: fila.titulo.trim(),
        cargo: fila.cargo.trim(),
        dni,
        domicilio: fila.domicilio.trim(),
        telefono: fila.telefono.trim(),
      });
      if (escrito) resultado.conteos.legajosVinculados += 1;
    } catch (error) {
      resultado.conteos.filasConError += 1;
      const mensaje = error instanceof Error ? error.message : 'error desconocido';
      // Sin datos personales: solo el número de fila del CSV y la causa técnica.
      resultado.errores.push(`fila ${numeroFila}: ${mensaje}`);
    }
  }
  return resultado;
}

export type OpcionesAdmin = {
  driver: DriverImportacion;
  tenantSlug: string;
  correo: string | null;
  regenerar: boolean;
};

/**
 * Usuario administrador del sistema (username `admin`). Rol
 * administrador_institucion: es el rol de administrador presente en la
 * matriz; administrador_plataforma no tiene permisos implementados hasta la
 * etapa 6. Sin DNI, sin matrícula y sin legajo.
 */
export async function importarAdmin(opciones: OpcionesAdmin): Promise<ResultadoParcial> {
  const { driver } = opciones;
  const resultado: ResultadoParcial = { conteos: conteosVacios(), credenciales: [], errores: [] };
  const tenant = await tenantPorSlug(driver, opciones.tenantSlug);
  if (!tenant) {
    resultado.errores.push('No existe un tenant activo con ese slug');
    return resultado;
  }
  const correo = opciones.correo?.trim().toLowerCase() || null;

  const existente = await buscarUsuarioPorUsername(driver, 'admin');
  try {
    let userId: string;
    if (existente) {
      userId = existente.id;
      resultado.conteos.usuariosActualizados += 1;
      if (correo) {
        await driver.consultarComoAdministrador(
          'update public.usuarios set email = $2, updated_at = now() where id = $1 and email is null',
          [userId, correo],
        );
      }
      if (opciones.regenerar) {
        const contrasena = generarContrasenaInicial();
        const hash = await hashContrasena(contrasena);
        await driver.consultarComoAdministrador(
          `update public.usuarios
           set password_hash = $2, password_actualizada_en = now(), debe_ofrecer_cambio = true,
               intentos_fallidos = 0, bloqueado_hasta = null, updated_at = now()
           where id = $1`,
          [userId, hash],
        );
        resultado.credenciales.push({
          apellido: '',
          nombres: '',
          username: 'admin',
          dni: '',
          contrasenaInicial: contrasena,
        });
        resultado.conteos.contrasenasGeneradas += 1;
      }
    } else {
      const contrasena = generarContrasenaInicial();
      const hash = await hashContrasena(contrasena);
      userId = await insertarUsuarioConAcceso(driver, {
        nombreVisible: 'Administración del sistema',
        username: 'admin',
        dni: null,
        correo,
        passwordHash: hash,
      });
      resultado.credenciales.push({
        apellido: '',
        nombres: '',
        username: 'admin',
        dni: '',
        contrasenaInicial: contrasena,
      });
      resultado.conteos.usuariosCreados += 1;
      resultado.conteos.contrasenasGeneradas += 1;
    }
    await asegurarPertenenciaYMembresia(driver, tenant.id, userId, 'administrador_institucion');
  } catch (error) {
    resultado.conteos.filasConError += 1;
    resultado.errores.push(error instanceof Error ? error.message : 'error desconocido');
  }
  return resultado;
}

export type FilaPadron = {
  titulo: string;
  apellido: string;
  nombres: string;
  matricula: string;
  domicilio: string;
  telefono: string;
};

export type OpcionesPadron = {
  driver: DriverImportacion;
  tenantSlug: string;
  filas: FilaPadron[];
};

/**
 * Padrón de matriculados: solo legajos, SIN cuenta de acceso ni DNI. La
 * conciliación es por matrícula dentro del tenant: si el legajo ya existe
 * (por ejemplo, alguien de la comisión) es la misma persona y solo se
 * actualizan los datos de contacto; nunca se duplica ni se desvincula su
 * usuario.
 */
export async function importarPadron(opciones: OpcionesPadron): Promise<ResultadoParcial> {
  const { driver } = opciones;
  const resultado: ResultadoParcial = { conteos: conteosVacios(), credenciales: [], errores: [] };
  const tenant = await tenantPorSlug(driver, opciones.tenantSlug);
  if (!tenant) {
    resultado.errores.push('No existe un tenant activo con ese slug');
    return resultado;
  }
  for (const [indice, fila] of opciones.filas.entries()) {
    const numeroFila = indice + 2;
    resultado.conteos.filasLeidas += 1;
    try {
      if (!fila.matricula.trim()) throw new Error('sin matrícula');
      if (!fila.apellido.trim() || !fila.nombres.trim()) throw new Error('sin apellido o nombres');
      const escrito = await upsertLegajo(driver, {
        tenantId: tenant.id,
        userId: null,
        matricula: fila.matricula.trim(),
        apellido: fila.apellido.trim(),
        nombres: fila.nombres.trim(),
        titulo: fila.titulo.trim(),
        cargo: '',
        dni: null,
        domicilio: fila.domicilio.trim(),
        telefono: fila.telefono.trim(),
      });
      if (escrito) resultado.conteos.legajosVinculados += 1;
    } catch (error) {
      resultado.conteos.filasConError += 1;
      resultado.errores.push(
        `fila ${numeroFila}: ${error instanceof Error ? error.message : 'error desconocido'}`,
      );
    }
  }
  return resultado;
}

export type OpcionesPruebas = {
  driver: DriverImportacion;
  tenantSlug: string;
  regenerar: boolean;
};

/**
 * Cuentas ficticias de demostración (CAMBIO 14/12 23:08), también en
 * producción. Marcadas con es_prueba en el usuario y en el legajo: nunca
 * aparecen en la nómina pública, el buscador, las métricas del panel ni las
 * exportaciones, y se desactivan de un solo cambio. Matrícula y DNI en rangos
 * evidentemente ficticios que no chocan con los reales.
 */
const CUENTAS_PRUEBA = [
  {
    username: 'prueba.profesional',
    nombreVisible: 'Profesional de Prueba',
    apellido: 'de Prueba',
    nombres: 'Profesional',
    dni: '99999991',
    rol: 'profesional',
    conLegajo: true,
    matricula: '9001',
  },
  {
    username: 'prueba.paciente',
    nombreVisible: 'Paciente de Prueba',
    apellido: 'de Prueba',
    nombres: 'Paciente',
    dni: '99999992',
    rol: 'paciente',
    conLegajo: false,
    matricula: '',
  },
] as const;

async function regenerarContrasena(driver: DriverImportacion, userId: string): Promise<string> {
  const contrasena = generarContrasenaInicial();
  const hash = await hashContrasena(contrasena);
  await driver.consultarComoAdministrador(
    `update public.usuarios
     set password_hash = $2, password_actualizada_en = now(), debe_ofrecer_cambio = true,
         intentos_fallidos = 0, bloqueado_hasta = null, updated_at = now()
     where id = $1`,
    [userId, hash],
  );
  return contrasena;
}

export async function importarPruebas(opciones: OpcionesPruebas): Promise<ResultadoParcial> {
  const { driver } = opciones;
  const resultado: ResultadoParcial = { conteos: conteosVacios(), credenciales: [], errores: [] };
  const tenant = await tenantPorSlug(driver, opciones.tenantSlug);
  if (!tenant) {
    resultado.errores.push('No existe un tenant activo con ese slug');
    return resultado;
  }

  for (const cuenta of CUENTAS_PRUEBA) {
    try {
      const existente = await buscarUsuarioPorUsername(driver, cuenta.username);
      let userId: string;
      if (existente) {
        userId = existente.id;
        resultado.conteos.usuariosActualizados += 1;
        if (opciones.regenerar) {
          const contrasena = await regenerarContrasena(driver, userId);
          resultado.credenciales.push({
            apellido: cuenta.apellido,
            nombres: cuenta.nombres,
            username: cuenta.username,
            dni: cuenta.dni,
            contrasenaInicial: contrasena,
          });
          resultado.conteos.contrasenasGeneradas += 1;
        }
      } else {
        const contrasena = generarContrasenaInicial();
        const hash = await hashContrasena(contrasena);
        userId = await insertarUsuarioConAcceso(driver, {
          nombreVisible: cuenta.nombreVisible,
          username: cuenta.username,
          dni: cuenta.dni,
          correo: null,
          passwordHash: hash,
          esPrueba: true,
        });
        resultado.credenciales.push({
          apellido: cuenta.apellido,
          nombres: cuenta.nombres,
          username: cuenta.username,
          dni: cuenta.dni,
          contrasenaInicial: contrasena,
        });
        resultado.conteos.usuariosCreados += 1;
        resultado.conteos.contrasenasGeneradas += 1;
      }

      await asegurarPertenenciaYMembresia(driver, tenant.id, userId, cuenta.rol);

      if (cuenta.conLegajo) {
        const escrito = await upsertLegajo(driver, {
          tenantId: tenant.id,
          userId,
          matricula: cuenta.matricula,
          apellido: cuenta.apellido,
          nombres: cuenta.nombres,
          titulo: '',
          cargo: '',
          dni: cuenta.dni,
          domicilio: '',
          telefono: '',
          esPrueba: true,
        });
        if (escrito) resultado.conteos.legajosVinculados += 1;
      }
    } catch (error) {
      resultado.conteos.filasConError += 1;
      // Sin datos personales: las cuentas de prueba son ficticias y el username es público por diseño.
      resultado.errores.push(
        `${cuenta.username}: ${error instanceof Error ? error.message : 'error desconocido'}`,
      );
    }
  }
  return resultado;
}

export type OpcionesAsociados = {
  driver: DriverImportacion;
  tenantSlug: string;
  filas: FilaPadron[];
};

/**
 * Cuentas de acceso para los asociados del padrón que todavía no tienen
 * usuario (CAMBIO 15/12 06:35 de la orden): rol profesional, DNI null (lo
 * completan después desde su perfil; el ingreso es por username o correo)
 * y vínculo al legajo EXISTENTE por matrícula — nunca se crea ni duplica
 * un legajo acá. El cruce con la comisión es por matrícula: si el legajo
 * ya tiene usuario vinculado, la fila se omite sin tocar nada, así que
 * re-correr es idempotente y no regenera contraseñas. Este modo no admite
 * --regenerar: omitir es la única operación sobre cuentas preexistentes.
 */
export async function importarAsociados(opciones: OpcionesAsociados): Promise<ResultadoParcial> {
  const { driver } = opciones;
  const resultado: ResultadoParcial = { conteos: conteosVacios(), credenciales: [], errores: [] };
  const tenant = await tenantPorSlug(driver, opciones.tenantSlug);
  if (!tenant) {
    resultado.errores.push('No existe un tenant activo con ese slug');
    return resultado;
  }
  for (const [indice, fila] of opciones.filas.entries()) {
    const numeroFila = indice + 2;
    resultado.conteos.filasLeidas += 1;
    try {
      if (!fila.matricula.trim()) throw new Error('sin matrícula');
      if (!fila.apellido.trim() || !fila.nombres.trim()) throw new Error('sin apellido o nombres');
      const matricula = fila.matricula.trim();

      const legajo = await buscarLegajoPorMatricula(driver, tenant.id, matricula);
      if (!legajo) throw new Error('no existe legajo con esa matrícula');
      if (legajo.userId) {
        resultado.conteos.omitidos += 1;
        continue;
      }

      const username = await usernameUnico(driver, candidatosUsername(fila.nombres, fila.apellido));
      const contrasena = generarContrasenaInicial();
      const hash = await hashContrasena(contrasena);
      const userId = await insertarUsuarioConAcceso(driver, {
        nombreVisible: `${fila.nombres.trim()} ${fila.apellido.trim()}`,
        username,
        dni: null,
        correo: null,
        passwordHash: hash,
      });
      resultado.credenciales.push({
        apellido: fila.apellido.trim(),
        nombres: fila.nombres.trim(),
        username,
        dni: '',
        contrasenaInicial: contrasena,
        matricula,
      });
      resultado.conteos.usuariosCreados += 1;
      resultado.conteos.contrasenasGeneradas += 1;

      await asegurarPertenenciaYMembresia(driver, tenant.id, userId, 'profesional');
      const escrito = await upsertLegajo(driver, {
        tenantId: tenant.id,
        userId,
        matricula,
        apellido: fila.apellido.trim(),
        nombres: fila.nombres.trim(),
        titulo: fila.titulo.trim(),
        cargo: '',
        dni: null,
        domicilio: fila.domicilio.trim(),
        telefono: fila.telefono.trim(),
      });
      if (escrito) resultado.conteos.legajosVinculados += 1;
    } catch (error) {
      resultado.conteos.filasConError += 1;
      resultado.errores.push(
        `fila ${numeroFila}: ${error instanceof Error ? error.message : 'error desconocido'}`,
      );
    }
  }
  return resultado;
}
