# ADR 0004 — API versionada en `/v1`

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

El frontend del Colegio y cualquier otro tenant van a acoplarse a esta API mientras las etapas se construyen. Hace falta poder cambiar el contrato sin romper a quien ya integró una versión.

## Decisión

- Las rutas de negocio usan versionado por URI de NestJS. La versión vigente es `/v1`.
- El borrador del contrato está en [openapi/v1.yaml](../openapi/v1.yaml).
- `GET /health` no lleva versión: es la sonda de proceso.
- Un cambio que rompa un cliente se publica como `/v2`. Mientras tanto se agregan campos o rutas sin sacar las que un cliente ya usa.
- Los `operationId` del OpenAPI están en inglés para un cliente generado. Las descripciones están en español.

## Consecuencias

- El otro repositorio tiene que apuntar a `/v1` y tratar el YAML como borrador: hoy casi todo responde 501.
- Hay que actualizar el YAML en el mismo cambio que implemente un endpoint.
