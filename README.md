# gestion-profesionales-api

API multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. Otro colegio o servicio se configura como un tenant más, sin un fork del código.

El frontend de ese Colegio está en [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) (Next.js) y consume `/v1`. Tiene su propio cerebro en `docs/CEREBRO.md` de ese repositorio. El contexto vivo de esta API es [docs/CEREBRO.md](docs/CEREBRO.md).

Quien mantiene el repositorio e implementa las etapas es Samuel Paredes.

## Requisitos

- Node.js 22 o superior y npm.
- No hace falta Docker ni Postgres instalado: en desarrollo y tests la base es PGlite (Postgres embebido en WASM).

## Correr en local, paso a paso

```bash
npm ci
cp .env.example .env
```

Generar los dos secretos locales y completarlos en `.env`:

```bash
openssl rand -base64 32   # pegar el resultado en DEV_AUTH_SECRET
openssl rand -base64 32   # pegar el resultado en CURSOR_SECRET
```

Aplicar migraciones y datos de prueba:

```bash
npm run db:migrate   # aplica las migraciones y sincroniza la matriz de permisos
npm run db:seed      # datos 100 % ficticios en colegio-podologos-jujuy y colegio-demo-b
```

Levantar la API:

```bash
npm run start:dev
```

La API escucha en el puerto **3001**. La base de PGlite queda en `.data/pglite` (ignorada por git; para empezar de cero, borrar `.data` y repetir migración y seed).

### Documentación interactiva

| Qué                 | URL                                     |
| ------------------- | --------------------------------------- |
| Swagger UI          | http://localhost:3001/docs              |
| OpenAPI en JSON     | http://localhost:3001/docs/openapi.json |
| Scalar (referencia) | http://localhost:3001/reference         |

## Usuarios de desarrollo

Con `AUTH_DRIVER=dev` no hay contraseñas ni Supabase: se inicia sesión con una clave de usuario. Todas las personas del seed son ficticias. Tenants del seed: `colegio-podologos-jujuy` (demo) y `colegio-demo-b` (segundo tenant, para probar el aislamiento).

| Clave (`usuario`)             | Rol                       | Tenant                  |
| ----------------------------- | ------------------------- | ----------------------- |
| `presidencia`                 | presidencia               | colegio-podologos-jujuy |
| `secretaria`                  | secretaria                | colegio-podologos-jujuy |
| `tesoreria`                   | tesoreria                 | colegio-podologos-jujuy |
| `profesional`                 | profesional (con legajo)  | colegio-podologos-jujuy |
| `profesional-sin-legajo`      | profesional (sin legajo)  | colegio-podologos-jujuy |
| `paciente`                    | paciente                  | colegio-podologos-jujuy |
| `multi-tenant`                | secretaria                | los dos tenants         |
| `administrador-institucion`   | administrador_institucion | colegio-podologos-jujuy |
| `pendiente-validacion`        | paciente sin validar      | colegio-podologos-jujuy |
| `administrador-plataforma`    | administrador_plataforma  | plataforma (sin tenant) |
| `presidencia-b`               | presidencia               | colegio-demo-b          |
| `secretaria-b`                | secretaria                | colegio-demo-b          |
| `tesoreria-b`                 | tesoreria                 | colegio-demo-b          |
| `administrador-institucion-b` | administrador_institucion | colegio-demo-b          |
| `profesional-b`               | profesional (con legajo)  | colegio-demo-b          |
| `paciente-b`                  | paciente                  | colegio-demo-b          |

### Cómo iniciar sesión

```bash
curl -X POST http://localhost:3001/v1/auth/dev/sesion \
  -H 'content-type: application/json' \
  -d '{"usuario":"presidencia"}'
```

Responde `{ "accessToken": "...", "expiraEn": ... }`. Después, en cada llamada:

```
Authorization: Bearer <accessToken>
X-Tenant-Slug: colegio-podologos-jujuy
```

El header `X-Tenant-Slug` solo elige a cuál de los tenants del usuario se entra (el servidor verifica la membresía; no es una prueba de identidad). Con un solo tenant se puede omitir. Ejemplo:

```bash
curl http://localhost:3001/v1/auth/me \
  -H "Authorization: Bearer <accessToken>" \
  -H "X-Tenant-Slug: colegio-podologos-jujuy"
```

## Correr junto al frontend

1. Esta API en el puerto 3001 (`npm run start:dev`).
2. El frontend [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) en el puerto 3000.
3. En el `.env` de esta API: `CORS_ORIGINS=http://localhost:3000`.
4. En el `.env.local` del frontend: `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001`.

## Configuración de la base de datos

### Hoy: PGlite

`DB_DRIVER=pglite` con `PGLITE_DATA_DIR=.data/pglite` (archivo local bajo `.data/`, ignorado por git). Los tests usan `memory://`, una base en memoria que no toca el disco. No hay contenedores ni servicios que levantar.

### Pasar a Neon (fase siguiente)

Los drivers `neon` y `supabase` existen como **stubs que fallan al iniciar con un mensaje claro** (`Driver de base "neon" no implementado todavía`): la interfaz está, la implementación no. Cuando se implemente:

- `DATABASE_URL`: cadena pooled (por el pooler de Neon), rol **`app_user` sin `BYPASSRLS`**, con `sslmode=require`. La usa la aplicación en runtime.
- `DATABASE_URL_UNPOOLED`: cadena directa (sin pooler), **solo para migraciones**. El pooler no sostiene el rol de migración ni algunas operaciones de DDL.
- El rol `app_user` se crea **por SQL y no desde la consola de Neon** (RN-0.31), para que quede en el mismo script que sus permisos y revocaciones.
- Las migraciones se corren con la URL directa (unpooled).
- Como el pooler no conserva el estado de sesión entre consultas, los settings (`app.current_tenant_id`, `app.current_user_id`, roles, `ver_eliminados`) se fijan con `set_config(..., true)` **dentro de cada transacción**, como ya hace el driver de PGlite. Nada de `SET` persistente.

### Pasar a Supabase

Para Supabase la base sigue el mismo esquema (driver `supabase` con las mismas variables), pero **la pieza que interesa es Auth**: `AUTH_DRIVER=supabase` valida los JWT de Supabase Auth por JWKS con claves asimétricas, usando `SUPABASE_URL`. El driver `dev` no existe en producción.

Los valores reales nunca van en el repositorio: `.env.example` solo tiene los nombres.

## Comandos de calidad

```bash
npm run lint           # ESLint
npm run typecheck      # tsc sin emitir
npm test               # unitarios e integración con PGlite en memoria
npm run test:e2e       # extremo a extremo
npm run build          # build de Nest
npm run format:check   # Prettier
npm run docs:matriz    # regenera docs/seguridad/matriz-roles-permisos.md desde src/modules/permisos/matriz.ts
```

## Importador de planillas

El importador migra legajos desde planillas CSV (ver [docs/migracion-de-datos.md](docs/migracion-de-datos.md)):

```bash
npm run importar -- --ayuda
```

Las planillas se leen **solo desde rutas fuera del repositorio o desde `data-local/`** (ignorada por git). Nunca se commitean planillas reales: contienen datos personales. Tampoco se lee ni se versiona `matriculados.csv`.

## Documentación

- Arquitectura: [docs/arquitectura.md](docs/arquitectura.md)
- Contrato: [docs/contrato-api.md](docs/contrato-api.md) y [docs/openapi/v1.yaml](docs/openapi/v1.yaml)
- Datos: [docs/modelo-de-datos.md](docs/modelo-de-datos.md)
- Roles: [docs/roles-y-permisos.md](docs/roles-y-permisos.md), [docs/seguridad/matriz-roles-permisos.md](docs/seguridad/matriz-roles-permisos.md) y [docs/matriz-endpoints-roles.md](docs/matriz-endpoints-roles.md)
- Runbooks operativos: [docs/runbooks/](docs/runbooks/)
- Decisiones: [docs/adr/](docs/adr/README.md)
- Cómo trabajar en el repo: [docs/AGENT.md](docs/AGENT.md)

## Etapas

El orden es el de la propuesta acordada. El detalle está en [docs/roadmap.md](docs/roadmap.md) y el plan de la fase 1 en [docs/plan-fase-1.md](docs/plan-fase-1.md).

1. **Legajos digitales y credencial con QR.**
2. **Agenda de turnos** (no se implementa en esta entrega).
3. **Portal público.** Cursos, eventos y padrón de habilitados.
4. **Historia clínica digital** (no implementada).
5. **Gestión económica** (no implementada).
6. **Comisión por uso del sistema (planificada).** Solo planificada: no se implementa hasta su aprobación.

En `feat/fase-1` están implementadas las etapas 0 (fundación), 1 (legajos y credencial, con la adenda de datos personales y formación) y 3 (portal público), con autenticación de desarrollo y PGlite.
