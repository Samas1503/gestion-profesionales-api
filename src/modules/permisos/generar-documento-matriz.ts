import { ACTORES, MATRIZ, Alcance } from './matriz';

const ROTULOS: Record<Alcance, string> = {
  si: 'Sí',
  propio: 'Propio',
  no: 'No',
  a_definir: 'A definir',
};

const ENCABEZADOS_ACTORES: Record<(typeof ACTORES)[number], string> = {
  presidencia: 'Presidencia',
  secretaria: 'Secretaría',
  tesoreria: 'Tesorería',
  administrador_institucion: 'Admin. institución',
  profesional: 'Profesional',
  paciente: 'Paciente',
  administrador_plataforma: 'Admin. plataforma',
  publico: 'Público',
};

const NOMBRES_ETAPA: Record<number, string> = {
  0: 'Etapa 0 — Fundación',
  1: 'Etapa 1 — Legajos y credencial',
  2: 'Etapa 2 — Agenda de turnos',
  3: 'Etapa 3 — Portal público',
  4: 'Etapa 4 — Historia clínica',
  5: 'Etapa 5 — Gestión económica',
  6: 'Etapa 6 — Comisión por uso (solo permisos)',
};

/** Arma el markdown de docs/seguridad/matriz-roles-permisos.md a partir de MATRIZ. Función pura. */
export function generarDocumentoMatriz(): string {
  const lineas: string[] = [];
  lineas.push('# Matriz de roles y permisos');
  lineas.push('');
  lineas.push(
    'Documento generado desde `src/modules/permisos/matriz.ts` con `npm run docs:matriz`. No editar a mano: el test de la matriz falla si no coincide.',
  );
  lineas.push('');
  lineas.push(
    'Nota de decisión: «2026-12-09: se elimina el rol comision por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.»',
  );
  lineas.push('');
  lineas.push(
    'Valores: **Sí** (acceso), **Propio** (solo lo suyo), **No** (denegado), **A definir** (denegado hasta cerrar la pregunta). Sin fila en `rol_permiso` equivale a No.',
  );
  lineas.push('');

  for (const etapa of [0, 1, 2, 3, 4, 5, 6] as const) {
    const filas = MATRIZ.filter((f) => f.etapa === etapa);
    if (!filas.length) continue;
    lineas.push(`## ${NOMBRES_ETAPA[etapa]}`);
    lineas.push('');
    lineas.push(
      `| Permiso | Descripción | ${ACTORES.map((a) => ENCABEZADOS_ACTORES[a]).join(' | ')} |`,
    );
    lineas.push(`| ------- | ----------- | ${ACTORES.map(() => '---').join(' | ')} |`);
    for (const fila of filas) {
      const celdas = ACTORES.map((a) => ROTULOS[fila.alcances[a]]);
      lineas.push(`| \`${fila.permiso}\` | ${fila.descripcion} | ${celdas.join(' | ')} |`);
    }
    lineas.push('');
  }

  lineas.push('## Diagrama ER de usuarios, roles y permisos');
  lineas.push('');
  lineas.push('```mermaid');
  lineas.push('erDiagram');
  lineas.push('  usuarios ||--o{ usuario_institucion : "pertenece"');
  lineas.push('  tenants ||--o{ usuario_institucion : "recibe"');
  lineas.push('  usuario_institucion ||--o{ membresias : "tiene roles"');
  lineas.push('  roles ||--o{ membresias : "otorga"');
  lineas.push('  usuarios ||--o{ roles_plataforma : "rol de plataforma"');
  lineas.push('  roles ||--o{ roles_plataforma : "clasifica"');
  lineas.push('  roles ||--o{ rol_permiso : "concede"');
  lineas.push('  permisos ||--o{ rol_permiso : "se concede"');
  lineas.push('  usuario_institucion ||--o{ validaciones_registro_usuario : "historial"');
  lineas.push('  usuarios ||--o{ pacientes : "vincula"');
  lineas.push('  usuarios {');
  lineas.push('    uuid id PK');
  lineas.push('    text auth_proveedor');
  lineas.push('    text email');
  lineas.push('    text nombre_visible');
  lineas.push('    text estado');
  lineas.push('  }');
  lineas.push('  roles {');
  lineas.push('    text codigo PK');
  lineas.push('    text ambito');
  lineas.push('    smallint nivel');
  lineas.push('  }');
  lineas.push('  usuario_institucion {');
  lineas.push('    uuid tenant_id PK');
  lineas.push('    uuid user_id PK');
  lineas.push('    text estado_validacion');
  lineas.push('    uuid validado_por');
  lineas.push('    uuid designado_por');
  lineas.push('  }');
  lineas.push('  membresias {');
  lineas.push('    uuid id PK');
  lineas.push('    uuid tenant_id FK');
  lineas.push('    uuid user_id FK');
  lineas.push('    text rol FK');
  lineas.push('    uuid otorgado_por');
  lineas.push('  }');
  lineas.push('  roles_plataforma {');
  lineas.push('    uuid user_id PK');
  lineas.push('    text rol PK');
  lineas.push('  }');
  lineas.push('  permisos {');
  lineas.push('    text codigo PK');
  lineas.push('    smallint etapa');
  lineas.push('    text descripcion');
  lineas.push('  }');
  lineas.push('  rol_permiso {');
  lineas.push('    text rol PK');
  lineas.push('    text permiso PK');
  lineas.push('    text alcance');
  lineas.push('  }');
  lineas.push('  validaciones_registro_usuario {');
  lineas.push('    uuid id PK');
  lineas.push('    uuid tenant_id FK');
  lineas.push('    uuid user_id FK');
  lineas.push('    text resultado');
  lineas.push('    uuid validado_por');
  lineas.push('    text validado_por_rol');
  lineas.push('  }');
  lineas.push('```');
  lineas.push('');
  return lineas.join('\n');
}
