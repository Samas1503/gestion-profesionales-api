// Inserción idempotente del seed: cada fila usa un UUID fijo y
// ON CONFLICT DO NOTHING, así correr el seed dos veces no duplica nada.
// ADR 0020: control plane (tenants, usuarios, pertenencia, membresías y roles
// de plataforma) queda en public.* explícito; los datos de negocio van en el
// schema tenant_<slug_seguro>_<uuid12> de cada institución.
import { createHash } from 'node:crypto';
import type { DbDriverAdministrador } from '../../database/db-driver';
import {
  nombreSchemaTenant,
  validarNombreSchemaTenant,
} from '../../database/provisionamiento/schema-nombre';
import {
  TENANT_DEMO_B_SLUG,
  TENANT_DEMO_SLUG,
  USUARIOS_DEV,
  type ClaveUsuarioDev,
} from '../../modules/auth/drivers/usuarios-dev';
import {
  CONFIGURACION_TENANT_SEED,
  ContenidoSeed,
  CredencialSeed,
  DocumentoSeed,
  FormacionSeed,
  HorarioSeed,
  MEMBRESIAS_DEV,
  ProfesionalSeed,
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
  TurnoSeed,
} from './datos';

async function q(driver: DbDriverAdministrador, sql: string, params: unknown[]): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

// Nombre calificado de una tabla del data plane (ADR 0020/0021). El seed solo
// conoce los dos tenants ficticios; el schema se deriva de id + slug interno y
// se valida antes de interpolar: nunca viene del cliente ni del CSV.
function slugSeedTenant(tenantId: string): string {
  if (tenantId === TENANT_DEMO_ID) return TENANT_DEMO_SLUG;
  if (tenantId === TENANT_DEMO_B_ID) return TENANT_DEMO_B_SLUG;
  throw new Error('El seed ficticio solo puede escribir en los tenants demo conocidos');
}

function tablaTenant(tenantId: string, tabla: string): string {
  return `${validarNombreSchemaTenant(nombreSchemaTenant(tenantId, slugSeedTenant(tenantId)))}.${tabla}`;
}

// sha256 hex del token opaco del QR. Replica hashTokenVerificacion del módulo
// de credenciales: es el único dato del índice de ruteo público.
function hashTokenVerificacion(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function insertarTenants(driver: DbDriverAdministrador): Promise<void> {
  // Control plane mínimo. La configuración operativa se siembra solo en
  // <schema>.configuracion con insertarConfiguracionTenant.
  await q(
    driver,
    `insert into public.tenants (id, slug, nombre, tipo, zona_horaria)
     values ($1, 'colegio-podologos-jujuy', 'Colegio de Podólogos de Jujuy (ficticio)', 'colegio', 'America/Argentina/Jujuy')
     on conflict do nothing`,
    [TENANT_DEMO_ID],
  );
  await q(
    driver,
    `insert into public.tenants (id, slug, nombre, tipo, zona_horaria)
     values ($1, 'colegio-demo-b', 'Colegio Demo B (ficticio)', 'colegio', 'America/Argentina/Jujuy')
     on conflict do nothing`,
    [TENANT_DEMO_B_ID],
  );
}

// Configuración operativa del tenant en su propio schema (ADR 0020):
// <schema>.configuracion(tenant_id, datos jsonb). El template ya crea la fila
// vacía al provisionar, así que el upsert es lo que asegura los datos y el
// seed sigue siendo idempotente.
export async function insertarConfiguracionTenant(
  driver: DbDriverAdministrador,
  tenantId: string,
  datos: Record<string, unknown> = CONFIGURACION_TENANT_SEED,
): Promise<void> {
  await q(
    driver,
    `insert into ${tablaTenant(tenantId, 'configuracion')} (tenant_id, datos)
     values ($1, $2::jsonb)
     on conflict (tenant_id) do update set datos = excluded.datos`,
    [tenantId, JSON.stringify(datos)],
  );
}

function nombreVisible(clave: string): string {
  const base = clave
    .split('-')
    .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
    .join(' ');
  return `${base} Ejemplo`;
}

// Un usuario por clave de USUARIOS_DEV. Todos activos salvo pendiente-validacion.
export async function insertarUsuarios(driver: DbDriverAdministrador): Promise<void> {
  for (const [clave, userId] of Object.entries(USUARIOS_DEV) as [ClaveUsuarioDev, string][]) {
    await q(
      driver,
      `insert into public.usuarios (id, auth_proveedor, email, nombre_visible, estado)
       values ($1, 'dev', $2, $3, $4)
       on conflict do nothing`,
      [
        userId,
        `${clave}@ejemplo.invalid`,
        nombreVisible(clave),
        clave === 'pendiente-validacion' ? 'pendiente' : 'activo',
      ],
    );
  }
}

// Pertenencia validada en el tenant de cada clave; pendiente-validacion queda
// pendiente y administrador-plataforma no pertenece a ningún tenant.
export async function insertarUsuarioInstitucion(driver: DbDriverAdministrador): Promise<void> {
  const pares = new Map<string, { tenantId: string; userId: string; estado: string }>();
  for (const m of MEMBRESIAS_DEV) {
    const clave = `${m.clave}|${m.tenantId}`;
    if (!pares.has(clave)) {
      pares.set(clave, {
        tenantId: m.tenantId,
        userId: USUARIOS_DEV[m.clave],
        estado: m.clave === 'pendiente-validacion' ? 'pendiente' : 'validado',
      });
    }
  }
  for (const par of pares.values()) {
    await q(
      driver,
      `insert into public.usuario_institucion (tenant_id, user_id, estado_validacion, validado_en)
       values ($1, $2, $3, case when $3 = 'validado' then now() else null end)
       on conflict do nothing`,
      [par.tenantId, par.userId, par.estado],
    );
  }
}

export async function insertarMembresias(driver: DbDriverAdministrador): Promise<void> {
  for (const m of MEMBRESIAS_DEV) {
    await q(
      driver,
      `insert into public.membresias (tenant_id, user_id, rol)
       values ($1, $2, $3)
       on conflict do nothing`,
      [m.tenantId, USUARIOS_DEV[m.clave], m.rol],
    );
  }
}

export async function insertarRolesPlataforma(driver: DbDriverAdministrador): Promise<void> {
  await q(
    driver,
    `insert into public.roles_plataforma (user_id, rol)
     values ($1, 'administrador_plataforma')
     on conflict do nothing`,
    [USUARIOS_DEV['administrador-plataforma']],
  );
}

export async function insertarProfesionales(
  driver: DbDriverAdministrador,
  profesionales: ProfesionalSeed[],
): Promise<void> {
  for (const p of profesionales) {
    await q(
      driver,
      `insert into ${tablaTenant(p.tenantId, 'profesionales')} (
         id, tenant_id, user_id, nombre_completo, matricula, estado_habilitacion, datos,
         nombre, apellido, fecha_alta_matricula, especialidades, lugar_atencion
       ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11::text[],$12)
       on conflict do nothing`,
      [
        p.id,
        p.tenantId,
        p.userId,
        p.nombreCompleto,
        p.matricula,
        p.estadoHabilitacion,
        JSON.stringify(p.datos),
        p.nombre,
        p.apellido,
        p.fechaAltaMatricula,
        p.especialidades,
        p.lugarAtencion,
      ],
    );
    await q(
      driver,
      `insert into ${tablaTenant(p.tenantId, 'profesionales_datos_personales')} (
         tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio
       ) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict do nothing`,
      [
        p.tenantId,
        p.id,
        p.datosPersonales.dni,
        p.datosPersonales.fechaNacimiento,
        p.datosPersonales.telefono,
        p.datosPersonales.email,
        p.datosPersonales.domicilio,
      ],
    );
    if (p.estadoHabilitacion === 'habilitado') {
      // ADR 0023: la precarga ficticia acompaña al legajo habilitado. El legajo
      // demo ya vinculado al usuario dev queda como vinculada; los demás quedan
      // pendientes para probar el primer ingreso federado.
      await q(
        driver,
        `insert into ${tablaTenant(p.tenantId, 'precargas_cuenta_profesional')} (
           tenant_id, profesional_id, email, estado, user_id, vinculada_en
         ) values ($1,$2,$3,$4,$5, case when $4 = 'vinculada' then now() else null end)
         on conflict (tenant_id, profesional_id) do nothing`,
        [
          p.tenantId,
          p.id,
          p.datosPersonales.email.trim().toLowerCase(),
          p.userId ? 'vinculada' : 'pendiente',
          p.userId,
        ],
      );
    }
  }
}

export async function insertarTiposDocumento(
  driver: DbDriverAdministrador,
  tenantId: string,
  tipos: { id: string; codigo: string; nombre: string; obligatorio: boolean }[],
): Promise<void> {
  for (const t of tipos) {
    await q(
      driver,
      `insert into ${tablaTenant(tenantId, 'tipos_documento')} (id, tenant_id, codigo, nombre, obligatorio)
       values ($1,$2,$3,$4,$5)
       on conflict do nothing`,
      [t.id, tenantId, t.codigo, t.nombre, t.obligatorio],
    );
  }
}

export async function insertarDocumentos(
  driver: DbDriverAdministrador,
  documentos: DocumentoSeed[],
): Promise<void> {
  for (const d of documentos) {
    await q(
      driver,
      `insert into ${tablaTenant(d.tenantId, 'documentos')} (
         id, tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en
       ) values ($1,$2,$3,$4,$5,$6, now())
       on conflict do nothing`,
      [d.id, d.tenantId, d.profesionalId, d.tipoDocumentoId, d.estado, d.anio],
    );
  }
}

export async function insertarCredenciales(
  driver: DbDriverAdministrador,
  credenciales: CredencialSeed[],
): Promise<void> {
  for (const c of credenciales) {
    const insertada = await driver.consultarComoAdministrador<{ id: string }>(
      `insert into ${tablaTenant(c.tenantId, 'credenciales')} (id, tenant_id, profesional_id, token_verificacion)
       values ($1,$2,$3,$4)
       on conflict do nothing
       returning id`,
      [c.id, c.tenantId, c.profesionalId, c.token],
    );
    // Índice público de ruteo (control plane, ADR 0020): hash(token) → tenant y
    // credencial. Es lo que escribe la emisión real para que la verificación
    // pública del QR encuentre el schema sin exponer el token. Solo si la
    // credencial se insertó: el token del seed es aleatorio por corrida y un
    // re-seed no debe acumular rutas de tokens que la tabla no guardó.
    if (insertada.length === 0) continue;
    await q(
      driver,
      `insert into public.ruteo_credenciales (token_hash, tenant_id, credencial_id)
       values ($1,$2,$3)
       on conflict do nothing`,
      [hashTokenVerificacion(c.token), c.tenantId, c.id],
    );
  }
}

export async function insertarFormaciones(
  driver: DbDriverAdministrador,
  formaciones: FormacionSeed[],
): Promise<void> {
  for (const f of formaciones) {
    await q(
      driver,
      `insert into ${tablaTenant(f.tenantId, 'formaciones')} (
         id, tenant_id, profesional_id, tipo, titulo, institucion, fecha, anio, horas, detalle, documento_id, estado_validacion, validada_en
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, case when $12 = 'validada' then now() else null end)
       on conflict do nothing`,
      [
        f.id,
        f.tenantId,
        f.profesionalId,
        f.tipo,
        f.titulo,
        f.institucion,
        f.fecha,
        f.anio,
        f.horas,
        f.detalle,
        f.documentoId,
        f.estadoValidacion,
      ],
    );
  }
}

export async function insertarContenidos(
  driver: DbDriverAdministrador,
  contenidos: ContenidoSeed[],
): Promise<void> {
  for (const c of contenidos) {
    await q(
      driver,
      `insert into ${tablaTenant(c.tenantId, 'contenidos')} (
         id, tenant_id, tipo, titulo, cuerpo, publicado, inicio, fin, abierto_otras_provincias
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict do nothing`,
      [
        c.id,
        c.tenantId,
        c.tipo,
        c.titulo,
        c.cuerpo,
        c.publicado,
        c.inicio,
        c.fin,
        c.abiertoOtrasProvincias,
      ],
    );
  }
}

// Franjas horarias de la agenda (etapa 2, PA-2.1: duración por franja). Las
// escribe el rol owner del seed como el resto del data plane, sin RLS de por
// medio; la aplicación las consume por las funciones SECURITY DEFINER.
export async function insertarHorarios(
  driver: DbDriverAdministrador,
  horarios: HorarioSeed[],
): Promise<void> {
  for (const h of horarios) {
    await q(
      driver,
      `insert into ${tablaTenant(h.tenantId, 'horarios')} (
         id, tenant_id, profesional_id, dia_semana, hora_inicio_min, hora_fin_min, duracion_turno_minutos
       ) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict do nothing`,
      [
        h.id,
        h.tenantId,
        h.profesionalId,
        h.diaSemana,
        h.horaInicioMin,
        h.horaFinMin,
        h.duracionTurnoMinutos,
      ],
    );
  }
}

// Turnos ficticios por la vía de dominio: reservar_turno upsert al paciente,
// inserta el turno y el trigger crea la ocupación con la exclusión anti-solape.
// Idempotente dentro de la semana: se salta si ya existe un turno del mismo
// profesional en el mismo instante; en corridas de semanas distintas los turnos
// viejos quedan atrás y se siembran los de la semana corriente. Hora Argentina
// fija (-03:00, sin DST): las fechas se computan en ese huso sin depender del
// TZ del proceso.
function proximoDiaSemana(diaSemana: number, horaMin: number): { inicio: Date; fin: Date } {
  const ahora = Date.now();
  const HUSO_MS = -3 * 60 * 60 * 1000;
  const ahoraArgentina = new Date(ahora + HUSO_MS);
  let delta = diaSemana - ahoraArgentina.getUTCDay();
  if (delta < 0) delta += 7;
  const candidato = new Date(
    Date.UTC(
      ahoraArgentina.getUTCFullYear(),
      ahoraArgentina.getUTCMonth(),
      ahoraArgentina.getUTCDate() + delta,
      0,
      0,
      0,
    ) +
      horaMin * 60 * 1000 -
      HUSO_MS,
  );
  const inicio =
    candidato.getTime() <= ahora
      ? new Date(candidato.getTime() + 7 * 24 * 60 * 60 * 1000)
      : candidato;
  return { inicio, fin: inicio };
}

export async function insertarTurnosSemilla(
  driver: DbDriverAdministrador,
  turnos: TurnoSeed[],
): Promise<void> {
  for (const t of turnos) {
    const { inicio } = proximoDiaSemana(t.diaSemana, t.horaMin);
    const fin = new Date(inicio.getTime() + t.duracionMin * 60 * 1000);
    const existente = await driver.consultarComoAdministrador(
      `select 1 from ${tablaTenant(t.tenantId, 'turnos')}
       where tenant_id = $1 and profesional_id = $2 and inicio = $3 and eliminado_en is null
       limit 1`,
      [t.tenantId, t.profesionalId, inicio.toISOString()],
    );
    if (existente.length > 0) continue;
    await q(
      driver,
      `select * from ${tablaTenant(t.tenantId, 'reservar_turno')}($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        t.profesionalId,
        t.documentoTipo,
        t.documentoNumero,
        t.nombreCompleto,
        t.telefono,
        inicio.toISOString(),
        fin.toISOString(),
        'web',
        null,
        null,
      ],
    );
  }
}
