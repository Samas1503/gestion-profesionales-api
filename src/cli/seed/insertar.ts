// Inserción idempotente del seed: cada fila usa un UUID fijo y
// ON CONFLICT DO NOTHING, así correr el seed dos veces no duplica nada.
import type { PgliteDriver } from '../../database/drivers/pglite.driver';
import { USUARIOS_DEV, type ClaveUsuarioDev } from '../../modules/auth/drivers/usuarios-dev';
import {
  ContenidoSeed,
  CredencialSeed,
  DocumentoSeed,
  FormacionSeed,
  MEMBRESIAS_DEV,
  ProfesionalSeed,
  TENANT_DEMO_B_ID,
  TENANT_DEMO_ID,
} from './datos';

async function q(driver: PgliteDriver, sql: string, params: unknown[]): Promise<void> {
  await driver.consultarComoAdministrador(sql, params);
}

export async function insertarTenants(driver: PgliteDriver): Promise<void> {
  await q(
    driver,
    `insert into public.tenants (id, slug, nombre, tipo, zona_horaria, configuracion)
     values ($1, 'colegio-podologos-jujuy', 'Colegio de Podólogos de Jujuy (ficticio)', 'colegio', 'America/Argentina/Jujuy', $2::jsonb)
     on conflict do nothing`,
    [
      TENANT_DEMO_ID,
      JSON.stringify({
        credencial: { urlVerificacionBase: 'http://localhost:3000/verificar' },
      }),
    ],
  );
  await q(
    driver,
    `insert into public.tenants (id, slug, nombre, tipo, zona_horaria, configuracion)
     values ($1, 'colegio-demo-b', 'Colegio Demo B (ficticio)', 'colegio', 'America/Argentina/Jujuy', $2::jsonb)
     on conflict do nothing`,
    [
      TENANT_DEMO_B_ID,
      JSON.stringify({
        credencial: { urlVerificacionBase: 'http://localhost:3000/verificar' },
      }),
    ],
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
export async function insertarUsuarios(driver: PgliteDriver): Promise<void> {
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
export async function insertarUsuarioInstitucion(driver: PgliteDriver): Promise<void> {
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

export async function insertarMembresias(driver: PgliteDriver): Promise<void> {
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

export async function insertarRolesPlataforma(driver: PgliteDriver): Promise<void> {
  await q(
    driver,
    `insert into public.roles_plataforma (user_id, rol)
     values ($1, 'administrador_plataforma')
     on conflict do nothing`,
    [USUARIOS_DEV['administrador-plataforma']],
  );
}

export async function insertarProfesionales(
  driver: PgliteDriver,
  profesionales: ProfesionalSeed[],
): Promise<void> {
  for (const p of profesionales) {
    await q(
      driver,
      `insert into public.profesionales (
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
      `insert into public.profesionales_datos_personales (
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
  }
}

export async function insertarTiposDocumento(
  driver: PgliteDriver,
  tenantId: string,
  tipos: { id: string; codigo: string; nombre: string; obligatorio: boolean }[],
): Promise<void> {
  for (const t of tipos) {
    await q(
      driver,
      `insert into public.tipos_documento (id, tenant_id, codigo, nombre, obligatorio)
       values ($1,$2,$3,$4,$5)
       on conflict do nothing`,
      [t.id, tenantId, t.codigo, t.nombre, t.obligatorio],
    );
  }
}

export async function insertarDocumentos(
  driver: PgliteDriver,
  documentos: DocumentoSeed[],
): Promise<void> {
  for (const d of documentos) {
    await q(
      driver,
      `insert into public.documentos (
         id, tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en
       ) values ($1,$2,$3,$4,$5,$6, case when $5 = 'presentado' then now() else null end)
       on conflict do nothing`,
      [d.id, d.tenantId, d.profesionalId, d.tipoDocumentoId, d.estado, d.anio],
    );
  }
}

export async function insertarCredenciales(
  driver: PgliteDriver,
  credenciales: CredencialSeed[],
): Promise<void> {
  for (const c of credenciales) {
    await q(
      driver,
      `insert into public.credenciales (id, tenant_id, profesional_id, token_verificacion)
       values ($1,$2,$3,$4)
       on conflict do nothing`,
      [c.id, c.tenantId, c.profesionalId, c.token],
    );
  }
}

export async function insertarFormaciones(
  driver: PgliteDriver,
  formaciones: FormacionSeed[],
): Promise<void> {
  for (const f of formaciones) {
    await q(
      driver,
      `insert into public.formaciones (
         id, tenant_id, profesional_id, tipo, titulo, institucion, fecha, anio, horas, detalle, documento_id
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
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
      ],
    );
  }
}

export async function insertarContenidos(
  driver: PgliteDriver,
  contenidos: ContenidoSeed[],
): Promise<void> {
  for (const c of contenidos) {
    await q(
      driver,
      `insert into public.contenidos (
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
