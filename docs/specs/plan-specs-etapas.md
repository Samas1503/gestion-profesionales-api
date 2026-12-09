# Plan de la rama `docs/specs-etapas` (sesión de specs)

Fecha: 2026-12-09. Solo documentación: nada se implementa desde esta rama. Un solo committer (el integrador); los work items no commitean y editan **solo** sus archivos.

## Numeración reservada

- ADR del backend: `0012` queda reservada para drivers de base y auth (la escribe `feat/fase-1`). Esta rama usa **0013** auditoría global, **0014** borrado lógico, **0015** usuarios, roles y permisos.
- ADR del frontend: **0005** sesión y guardias por permiso desde `/v1/auth/me`.

## Decisiones compartidas (fijadas por el integrador, todos los work items las respetan)

1. Roles finales: `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente` (por tenant), `administrador_plataforma` (sin tenant, `roles_plataforma`) y **público**. `comision` se elimina (nota de decisión 2026-12-09). «Etapa 6 — comisión por uso» no es el rol y no se toca.
2. Permisos con el mismo formato que `auditoria.accion`: `recurso.accion` (`^[a-z_]+\.[a-z_]+$`). Alcance por celda: **Sí / Propio / No / A definir** (= denegar).
3. Membresía: se reutiliza `membresias` como `usuario_institucion` (una fila por usuario y tenant, con estado de validación); los roles pasan a `usuario_rol` (membresía × rol). `membresias.rol` queda deprecada y se retira en una migración posterior.
4. Identidad: `usuarios` guarda el id del proveedor externo (Supabase Auth / driver `dev`), nunca contraseñas.
5. Auditoría: se **extiende** `public.auditoria` con una migración nueva (ip, user_agent, método, ruta plantilla, resultado, status, diff enmascarado, hash encadenado opcional). Append-only. Denegaciones 401/403 también se registran. Hora en `timestamptz` (UTC), presentación en `America/Argentina/Jujuy`.
6. Borrado lógico: `eliminado_en`, `eliminado_por`, `motivo_eliminacion` en toda tabla salvo `auditoria`; `REVOKE DELETE` a `app_user`; índices únicos parciales `WHERE eliminado_en IS NULL`; política RLS restrictiva que oculta eliminados salvo `app.incluir_eliminados()` activado por el servidor tras verificar el permiso. Registros clínicos append-only: columnas por consistencia, sin borrado (corrección por anulación).
7. Historia clínica: núcleo relacional + plantillas versionadas + `hc_respuestas` JSONB validado por JSON Schema de la versión. Nombres de tablas según `docs/referencias/historia-clinica-generica-analisis.md`.

## Work items

| ID  | Objetivo | Archivos propios (exclusivos) | Lee | Depende de | Aceptación |
| --- | -------- | ----------------------------- | --- | ---------- | ---------- |
| S1 | Auditoría global: ADR + anexo de etapa 0 | back `docs/adr/0013-auditoria-global.md`, `docs/specs/etapa-0-anexo-auditoria.md` | ORDEN-AUDITORIA, etapa 0, migración `…120000` | — | Columnas, índices, append-only, interceptor + servicio, IP con proxy confiable, enmascarado, retención, `GET /v1/auditoria`, tests e2e, Mermaid |
| S2 | Borrado lógico: ADR + anexo de etapa 0 | back `docs/adr/0014-borrado-logico.md`, `docs/specs/etapa-0-anexo-borrado-logico.md` | ORDEN-BORRADO-LOGICO, specs 1–5 | — | Convención, helper, RLS, restauración, cascadas por entidad, conciliación RN-1.3 y DELETE de contenidos, tests |
| S3 | Usuarios, roles y permisos: ADR + anexo + matriz | back `docs/adr/0015-usuarios-roles-permisos.md`, `docs/specs/etapa-0-anexo-usuarios-roles-permisos.md`, `docs/roles-y-permisos.md` | ORDEN-USUARIOS-Y-ROLES, ORDEN-ROLES, specs 0–6 | — | ER Mermaid, catálogo de permisos, matriz completa etapas 0–6 × 7 roles + público, 3 capas, no escalamiento, endpoints, seeds ficticios 2 tenants |
| S4 | Quitar `comision` del backend | back: todo `docs/**` con la palabra salvo `roles-y-permisos.md`, `CEREBRO.md`, `specs/README.md`, `specs/plan-specs-etapas.md` y los archivos de S1–S3 | ORDEN-ROLES | — | `rg -w comision docs` solo devuelve notas de decisión |
| S5 | Quitar `comision` del frontend | front: todo `docs/**` y `AGENTS.md` con la palabra, incluido el borrador sin commitear de etapa 4, salvo `specs/README.md` | ORDEN-ROLES | — | Ídem en el front |
| S6 | Seguridad en el frontend: ADR + anexo de etapa 0 | front `docs/adr/0005-sesion-y-guardias-por-permiso.md`, `docs/specs/etapa-0-anexo-seguridad.md` | órdenes de auditoría, borrado y roles (secciones Frontend) | — | `X-Request-Id`, pantalla de auditoría, UX de eliminar/restaurar, guardias por permiso, administración de usuarios |
| H1 | HC genérica — núcleo (back) | back `docs/specs/etapa-4-historia-clinica.md` | ORDEN-ESPEC-HC-GENERICA, análisis, anexo A | S4 | Tablas del núcleo, endpoints, RLS, Ley 26.529/25.326, FHIR, Mermaid |
| H2 | HC genérica — anexo B plantillas (back) | back `docs/specs/etapa-4-anexo-b-plantillas-configurables.md`, `docs/preguntas-abiertas.md` | ídem + plantilla de referencia | S4 | Versionado, catálogos con ajustes, `bilateral`, `zona_corporal`, consentimientos, layouts, instancia Jujuy como datos, trazabilidad, PA-4.x |
| H3 | HC genérica — front (retoma el borrador) | front `docs/specs/etapa-4-historia-clinica-podologica.md`, `docs/specs/etapa-4-historia-clinica.md`, `docs/preguntas-abiertas.md` | ídem + specs H1/H2 | S5, H1, H2 (interfaz) | Renderizador dinámico, administración de plantillas, mapa 3D, consentimiento y firma, exportación |

Integrador (fuera de toda fila): `docs/specs/README.md` de ambos repos, `docs/specs/etapa-0-*.md` principal de ambos (RT-0.5 y enlaces a anexos), `docs/adr/README.md` de ambos, `docs/CEREBRO.md` de ambos, entradas nuevas del glosario, este plan.

## Oleadas

1. S1–S6 en paralelo (6). Integración, commit por work item y push.
2. H1 y H2 en paralelo; H3 al tener la interfaz de H1/H2. Integración, commit y push.
3. Índices, cerebros y revisión final.
