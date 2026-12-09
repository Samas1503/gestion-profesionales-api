import { DbDriver } from '../../database/db-driver';
import { MATRIZ, ACTORES, Alcance } from './matriz';

type DriverAdmin = DbDriver & {
  consultarComoAdministrador?<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
};

function sqlTexto(valor: string): string {
  return `'${valor.replaceAll("'", "''")}'`;
}

/**
 * Vuelca la MATRIZ a permisos y rol_permiso, de forma idempotente (upsert).
 * Corre como administrador porque los catálogos no tienen escritura para app_user.
 * Los valores salen de MATRIZ (código fuente), nunca de la entrada del usuario.
 * TODO(integrador): enganchar en el runner de migraciones después de aplicar los archivos.
 */
export async function sincronizarPermisos(driver: DriverAdmin): Promise<void> {
  const ejecutar = async (sql: string, params: unknown[]): Promise<void> => {
    if (driver.consultarComoAdministrador) {
      await driver.consultarComoAdministrador(sql, params);
      return;
    }
    // Respaldo sin parametrización: los valores son de MATRIZ y se escapan igual.
    let indice = 0;
    const interpolado = sql.replace(/\$\d+/g, () => sqlTexto(String(params[indice++] ?? '')));
    await driver.ejecutarComoAdministrador(interpolado);
  };

  for (const fila of MATRIZ) {
    await ejecutar(
      `insert into public.permisos(codigo, etapa, descripcion) values($1,$2,$3)
       on conflict(codigo) do update set etapa = excluded.etapa, descripcion = excluded.descripcion`,
      [fila.permiso, fila.etapa, fila.descripcion],
    );
    for (const actor of ACTORES) {
      if (actor === 'publico') continue;
      const alcance: Alcance = fila.alcances[actor];
      if (alcance === 'no') {
        await ejecutar('delete from public.rol_permiso where rol=$1 and permiso=$2', [
          actor,
          fila.permiso,
        ]);
        continue;
      }
      await ejecutar(
        `insert into public.rol_permiso(rol, permiso, alcance) values($1,$2,$3)
         on conflict(rol, permiso) do update set alcance = excluded.alcance`,
        [actor, fila.permiso, alcance],
      );
    }
  }
}
