import { DbDriver, Trx } from '../../database/db-driver';
import { RegistroFusionado } from './modelo';

export type ConteosEscritura = {
  legajosInsertados: number;
  legajosActualizados: number;
  documentosEscritos: number;
  tiposDocumentoNuevos: number;
};

function vacio(v: string | undefined): boolean {
  return v === undefined || v.trim() === '';
}

function emailPrecarga(email: string | undefined): string | null {
  const normalizado = email?.trim().toLowerCase() ?? '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado) ? normalizado : null;
}

/** ADR 0023 dentro de la misma transacción de importación, sin copiar emails a auditoría. */
async function asegurarPrecargaImportada(
  trx: Trx,
  tenantId: string,
  profesionalId: string,
  email: string | undefined,
): Promise<void> {
  const normalizado = emailPrecarga(email);
  const existentes = await trx.query<{ id: string; email: string | null; estado: string }>(
    `select id, email, estado from precargas_cuenta_profesional
     where tenant_id = $1 and profesional_id = $2`,
    [tenantId, profesionalId],
  );
  let resultado: 'precarga_pendiente' | 'precarga_actualizada' | null = null;
  if (existentes.length === 0) {
    await trx.query(
      `insert into precargas_cuenta_profesional(tenant_id, profesional_id, email)
       values ($1,$2,$3)`,
      [tenantId, profesionalId, normalizado],
    );
    resultado = 'precarga_pendiente';
  } else if (
    existentes[0].estado === 'pendiente' &&
    (existentes[0].email?.trim().toLowerCase() ?? null) !== normalizado
  ) {
    await trx.query(
      `update precargas_cuenta_profesional
       set email = $3
       where tenant_id = $1 and profesional_id = $2 and estado = 'pendiente'`,
      [tenantId, profesionalId, normalizado],
    );
    resultado = 'precarga_actualizada';
  }
  if (!resultado) return;
  await trx.query('select registrar_auditoria($1::jsonb)', [
    JSON.stringify({
      cadena_hash: process.env.AUDITORIA_CADENA_HASH === 'false' ? 'false' : 'true',
      origen: 'dominio',
      accion: 'usuario.generar_automatico',
      recurso_tipo: 'profesional',
      recurso_id: profesionalId,
      detalle: { resultado },
    }),
  ]);
}

/**
 * Escribe los legajos fusionados en UNA transacción con el rol de contexto
 * `sistema` (D22: las políticas de escritura lo admiten). Upsert por matrícula
 * vigente. Si algo falla, la transacción entera se revierte y no queda nada
 * escrito. Cierra con una fila de auditoría `legajo.importar` con conteos
 * (RN-1.14), sin datos personales.
 *
 * ADR 0020: al abrir la transacción el driver resuelve el schema del tenant
 * desde public.tenants y fija `search_path = <schema>,app,public`. Por eso las
 * tablas de negocio van sin calificar (resuelven al schema tenant) y la
 * auditoría llama `registrar_auditoria` sin calificar, según el contrato: en
 * una transacción de tenant resuelve a la función homónima del schema tenant;
 * si no existe, cae a `app.registrar_auditoria` (plataforma).
 */
export async function escribirLegajos(
  driver: DbDriver,
  tenantId: string,
  registros: RegistroFusionado[],
): Promise<ConteosEscritura> {
  return driver.transaccion(
    { tenantId, userId: null, roles: ['sistema'], profesionalId: null },
    async (trx) => {
      const conteos: ConteosEscritura = {
        legajosInsertados: 0,
        legajosActualizados: 0,
        documentosEscritos: 0,
        tiposDocumentoNuevos: 0,
      };

      for (const registro of registros) {
        const vigentes = await trx.query<{ id: string }>(
          `select id from profesionales
           where tenant_id = $1 and matricula = $2 and eliminado_en is null`,
          [tenantId, registro.matricula],
        );
        let profesionalId: string;
        if (vigentes.length > 0) {
          profesionalId = vigentes[0].id;
          await trx.query(
            `update profesionales
             set nombre_completo = $3, nombre = $4, apellido = $5, estado_habilitacion = $6,
                 fecha_alta_matricula = $7, especialidades = $8::text[], lugar_atencion = $9, datos = $10::jsonb
             where tenant_id = $1 and id = $2`,
            [
              tenantId,
              profesionalId,
              registro.nombreCompleto,
              registro.nombre ?? null,
              registro.apellido ?? null,
              registro.estadoHabilitacion,
              registro.fechaAltaMatricula ?? null,
              registro.especialidades,
              registro.lugarAtencion ?? null,
              JSON.stringify(registro.datos),
            ],
          );
          conteos.legajosActualizados += 1;
        } else {
          const insertado = await trx.query<{ id: string }>(
            `insert into profesionales
               (tenant_id, nombre_completo, nombre, apellido, matricula, estado_habilitacion,
                fecha_alta_matricula, especialidades, lugar_atencion, datos)
             values ($1, $2, $3, $4, $5, $6, $7, $8::text[], $9, $10::jsonb)
             returning id`,
            [
              tenantId,
              registro.nombreCompleto,
              registro.nombre ?? null,
              registro.apellido ?? null,
              registro.matricula,
              registro.estadoHabilitacion,
              registro.fechaAltaMatricula ?? null,
              registro.especialidades,
              registro.lugarAtencion ?? null,
              JSON.stringify(registro.datos),
            ],
          );
          profesionalId = insertado[0].id;
          conteos.legajosInsertados += 1;
        }

        // Datos personales 1:1, solo si el registro trae alguno.
        const dp = registro.datosPersonales;
        const tieneDatosPersonales = [
          dp.dni,
          dp.fechaNacimiento,
          dp.telefono,
          dp.email,
          dp.domicilio,
        ].some((v) => !vacio(v));
        if (tieneDatosPersonales) {
          await trx.query(
            `insert into profesionales_datos_personales
               (tenant_id, profesional_id, dni, fecha_nacimiento, telefono, email, domicilio)
             values ($1, $2, $3, $4, $5, $6, $7)
             on conflict (tenant_id, profesional_id) do update
             set dni = excluded.dni, fecha_nacimiento = excluded.fecha_nacimiento,
                 telefono = excluded.telefono, email = excluded.email, domicilio = excluded.domicilio`,
            [
              tenantId,
              profesionalId,
              dp.dni ?? null,
              dp.fechaNacimiento ?? null,
              dp.telefono ?? null,
              dp.email ?? null,
              dp.domicilio ?? null,
            ],
          );
        }

        if (registro.estadoHabilitacion === 'habilitado') {
          await asegurarPrecargaImportada(trx, tenantId, profesionalId, dp.email);
        }

        // Documentos por tipo. El tipo se crea si no existe (upsert por código).
        // Una celda legacy "faltante" no se materializa: desde RN-1.18 el
        // faltante se deriva por ausencia de aprobado y no existe como fila.
        for (const [codigo, doc] of Object.entries(registro.documentos)) {
          if (doc.estado !== 'presentado') continue;
          const tipos = await trx.query<{ id: string }>(
            `select id from tipos_documento
             where tenant_id = $1 and codigo = $2 and eliminado_en is null`,
            [tenantId, codigo],
          );
          let tipoId: string;
          if (tipos.length > 0) {
            tipoId = tipos[0].id;
          } else {
            const nuevo = await trx.query<{ id: string }>(
              `insert into tipos_documento (tenant_id, codigo, nombre, obligatorio)
               values ($1, $2, $2, false) returning id`,
              [tenantId, codigo],
            );
            tipoId = nuevo[0].id;
            conteos.tiposDocumentoNuevos += 1;
          }
          const existentes = await trx.query<{ id: string }>(
            `select id from documentos
             where tenant_id = $1 and profesional_id = $2 and tipo_documento_id = $3
               and eliminado_en is null`,
            [tenantId, profesionalId, tipoId],
          );
          if (existentes.length > 0) {
            await trx.query(
              `update documentos
               set estado = $4, anio = $5,
                   presentado_en = case when $4 = 'presentado' then now() else null end
               where tenant_id = $1 and id = $2`,
              [tenantId, existentes[0].id, tipoId, doc.estado, doc.anio],
            );
          } else {
            await trx.query(
              `insert into documentos
                 (tenant_id, profesional_id, tipo_documento_id, estado, anio, presentado_en)
               values ($1, $2, $3, $4, $5, case when $4 = 'presentado' then now() else null end)`,
              [tenantId, profesionalId, tipoId, doc.estado, doc.anio],
            );
          }
          conteos.documentosEscritos += 1;
        }
      }

      // Auditoría de la importación con conteos, dentro de la misma transacción
      // (RN-1.14). El detalle no lleva datos personales. Sin calificar: en una
      // transacción de tenant resuelve a la función homónima del schema tenant.
      await trx.query('select registrar_auditoria($1::jsonb)', [
        JSON.stringify({
          cadena_hash: process.env.AUDITORIA_CADENA_HASH === 'false' ? 'false' : 'true',
          origen: 'dominio',
          accion: 'legajo.importar',
          recurso_tipo: 'legajo',
          recurso_id: null,
          request_id: null,
          metodo: null,
          ruta: null,
          status: null,
          resultado: 'exito',
          ip: null,
          user_agent: null,
          detalle: {
            legajosInsertados: conteos.legajosInsertados,
            legajosActualizados: conteos.legajosActualizados,
            documentosEscritos: conteos.documentosEscritos,
            tiposDocumentoNuevos: conteos.tiposDocumentoNuevos,
          },
          diff: null,
        }),
      ]);

      return conteos;
    },
  );
}
