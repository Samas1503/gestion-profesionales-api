# Guía para agentes

Leé esto junto con [CEREBRO.md](CEREBRO.md) y [GLOSARY.md](GLOSARY.md) antes de tocar el repo. Al cerrar la sesión, actualizá el cerebro como dice la skill `.cursor/skills/cerebro/SKILL.md`.

## Contexto

Backend genérico y multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con cerebro propio en `docs/CEREBRO.md`. El contrato entre los dos es [openapi/v1.yaml](openapi/v1.yaml).

Quien implementa las etapas es el responsable del repositorio. Una sesión de agente no "completa" una etapa de paso: hace la fundación, un módulo acotado o la documentación que le pidieron.

## Límites de los módulos

| Carpeta                        | Toca                                | No adelanta                                                         |
| ------------------------------ | ----------------------------------- | ------------------------------------------------------------------- |
| `src/modules/tenants`          | Alta operativa y lectura del tenant | Reglas de un colegio en particular                                  |
| `src/modules/auth`             | JWT, membresía, guard               | Contraseñas propias                                                 |
| `src/modules/profesionales`    | Legajo y habilitación               | Historia clínica                                                    |
| `src/modules/documentos`       | Presentado / faltante               | El padrón público                                                   |
| `src/modules/credenciales`     | Token y verificación mínima         | Datos del legajo en la respuesta pública                            |
| `src/modules/turnos`           | Agenda, reserva, estados            | El envío en sí                                                      |
| `src/modules/notificaciones`   | Cola, proveedores, webhook          | Decidir el texto clínico                                            |
| `src/modules/contenidos`       | Portal, cursos, eventos             | Inscripciones, que no están pedidas                                 |
| `src/modules/historia-clinica` | Historia y ficha                    | Finanzas                                                            |
| `src/modules/finanzas`         | Movimientos y fondos (etapa 5)      | Aranceles inventados, cuotas por asociado (etapa 6, no implementar) |

## Reglas de tenant

- Toda query de negocio filtra por el tenant del contexto. Usá `tenantContext.requireTenantId()` cuando el contexto esté conectado a la request.
- Al abrir la transacción: `SELECT set_config('app.current_tenant_id', $1, true)` con el rol `app_user`.
- No leas ni escribas con `service_role`.
- No autorizes con `user_metadata`.
- No aceptes el tenant desde un header como prueba de identidad. El slug público se resuelve en el servidor.
- Las FK nuevas entre tablas del tenant son `(tenant_id, id)`.
- Tabla nueva en `public`: `tenant_id NOT NULL`, índice de la FK, `ENABLE` y `FORCE ROW LEVEL SECURITY`, política con `(SELECT app.current_tenant_id())`, y `GRANT` explícito a `app_user`. Sin `GRANT` a `anon` ni a `authenticated`.

## Convenciones

- TypeScript estricto, NestJS 11, módulos en `src/modules/<nombre>`.
- El código y los identificadores van en español de dominio cuando el concepto es del Colegio (`turno`, `matricula`) y en inglés cuando es de plataforma (`controller`, `provider`).
- Los `TODO` citan la etapa: `TODO(etapa-2): …`.
- No dejes un endpoint que devuelva datos de mentira. Hasta implementar, `NotImplementedException`.
- El OpenAPI se actualiza en el mismo cambio que el endpoint.
- Commits convencionales. Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Comandos

```bash
npm ci
npm run lint
npm run format:check
npm test
npm run build
```

Base local:

```bash
docker compose up -d
export DATABASE_MIGRATION_URL=postgresql://postgres@localhost:5432/gestion
export DATABASE_URL=postgresql://app_user@localhost:5432/gestion
APPLY_SEED=1 bash scripts/apply-migrations.sh
bash scripts/db-smoke.sh
```

El compose local no tiene clave. No copies esa configuración a un entorno compartido.

## Cómo agregar un módulo

1. Carpeta `src/modules/<nombre>` con módulo, controlador y servicio.
2. Importarlo en `src/app.module.ts`.
3. Rutas bajo versión `'1'`.
4. Documentar la ruta en `docs/openapi/v1.yaml` y, si cambia el dominio, en `docs/modelo-de-datos.md`.
5. Si hay tablas, una migración nueva. No edites una migración ya aplicada.
6. Anotá el estado en `docs/CEREBRO.md`.

## Cómo agregar una migración

Si está el CLI de Supabase, creá el archivo con `supabase migration new <nombre>` para que el timestamp lo genere la herramienta. Si no, usá `supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql`.

La migración tiene que poder correr en Postgres 16 local y en Supabase. No dependas de `auth.uid()` salvo que el archivo declare que es solo para Supabase. Preferí `SECURITY INVOKER`. Un `SECURITY DEFINER` va en el schema `app`, con `search_path` vacío, `REVOKE` de `PUBLIC`, y sin otorgarlo a `anon`.

## Qué no hacer

- No implementar el flujo de una etapa "de yapa".
- No inventar campos de negocio, zonas del pie, tipos de prontuario, precios, cuotas ni textos de chatbot. Si falta un dato, va a `docs/preguntas-abiertas.md`.
- No poner secretos, precios, acuerdos privados ni datos personales en el repo, en el cerebro ni en los ejemplos. El seed solo tiene un tenant `dev`.
- No usar la matrícula como token del QR.
- No debilitar la exclusión de `ocupaciones_agenda` para "arreglar" un 409.
- No desactivar RLS para que un test pase.
- No desplegar el esqueleto: el guard no existe y las rutas de negocio están abiertas, aunque respondan 501.
- No copiar el cerebro del frontend acá, ni este allá. Se cruzan por el OpenAPI.

## Dónde están las specs

- Visión: `docs/vision-y-alcance.md`
- Arquitectura y alta de tenant: `docs/arquitectura.md`
- Datos: `docs/modelo-de-datos.md`
- Contrato: `docs/openapi/v1.yaml` y `docs/contrato-api.md`
- Roles: `docs/roles-y-permisos.md`
- Etapas: `docs/roadmap/`
- Turnos: `docs/modulos/turnos.md`
- Migración desde Excel, papel y Geblix: `docs/migracion-de-datos.md`
- ADRs: `docs/adr/`
- Preguntas: `docs/preguntas-abiertas.md`
