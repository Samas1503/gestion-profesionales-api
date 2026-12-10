# Contrato de la API

> **Estado de sincronización (2026-12-09):** documento parcialmente histórico. El runtime ya usa problem+json, paginación por cursor, auth dev y permisos; además varios endpoints implementados no están reflejados en `openapi/v1.yaml`. La sincronización es WI-H. Mientras tanto, verificá controladores, DTOs y [CEREBRO.md](CEREBRO.md) antes de integrar.

Borrador en [openapi/v1.yaml](openapi/v1.yaml). Versión de URL: `/v1`. Decisión: [ADR 0004](adr/0004-api-versionada-en-v1.md).

El frontend [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) es el primer cliente. Tiene que tratar este YAML como borrador.

## Cómo se llama

- Base local: `http://localhost:3000`.
- Sonda: `GET /health` → `{ "status": "ok", "service": "gestion-profesionales-api" }`.
- Negocio: prefijo `/v1`.
- Sesión: `Authorization: Bearer <jwt de Supabase>`.
- Rutas públicas de un tenant: `/v1/publico/{tenantSlug}/...` y `GET /v1/verificacion/{token}`.
- La reserva con DNI (`POST /v1/turnos`) no lleva el permiso de legajos. Cómo se autentica esa ruta (pública acotada o con sesión) sigue abierto en la matriz de roles. El YAML la deja sin `bearerAuth` porque el criterio habla de una persona que ingresa su DNI, no de una cuenta.

Los nombres de JSON van en camelCase. Las columnas de Postgres van en snake_case. Los `operationId` están en inglés.

## Errores

El cuerpo es el de NestJS: `statusCode`, `message`, `error`.

| Código | Cuándo                                                                   |
| ------ | ------------------------------------------------------------------------ |
| 401    | JWT ausente o inválido, en una ruta que pide sesión                      |
| 403    | El rol no puede hacer la acción. La matriz todavía tiene celdas abiertas |
| 404    | No existe en este tenant. No se dice si existe en otro                   |
| 409    | El turno o el bloqueo se superpone (`23P01`)                             |
| 501    | El endpoint está en el contrato y no está implementado                   |

Hoy, salvo `/health`, las rutas cableadas responden 501. No todas las rutas del YAML tienen controlador: el YAML es la lista a implementar y el controlador es un marcador de módulo. Al implementar, el controlador y el YAML tienen que coincidir.

## Paginación

No está definida. Los listados del borrador son un arreglo. Cuando haga falta un cursor, se agrega sin romper el verbo ya publicado, o se pasa a `/v2` si eso no se puede.

## Qué no viaja

La verificación y el padrón no incluyen documento, teléfono, mail ni el JSON del legajo. Los montos de cuotas no tienen un valor por defecto en el contrato.
