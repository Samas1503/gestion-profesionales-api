# ADR 0007 — Arquitectura MVC en capas por módulo

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

Las cinco etapas agregan reglas de negocio sensibles: legajos, agenda, historia clínica y finanzas. Si esas reglas quedan en controllers o acopladas a un ORM, se vuelven difíciles de probar y de auditar. El tamaño del primer tenant no justifica una arquitectura hexagonal completa con puertos para todo.

## Decisión

Cada módulo vive en `src/modules/<modulo>` y ordena sus capas adentro: `controllers`, `services`, `repositories`, `dto`, `entities` y `mappers`.

- Controller: solo HTTP. Recibe DTO validado, llama a un método del service y devuelve DTO. No importa repositories, `kysely`, `pg` ni `database/`.
- Service: casos de uso y reglas. Abre transacción con `TransactionRunner`, pasa `trx` y lanza `ErrorDeDominio`.
- Repository: única capa con SQL/Kysely. Recibe `trx`, incluye `tenant_id` en el `WHERE` además de la RLS y devuelve entities.
- DTO y entities no tienen lógica. Los DTOs usan class-validator y decoradores de OpenAPI.
- Un módulo exporta solo su service. Providers singleton; el contexto viaja por AsyncLocalStorage.
- Integraciones externas sí usan interfaz y token, como ya decide [ADR 0005](0005-proveedores-de-notificacion.md).

La separación se verifica con reglas ESLint de imports y `test/architecture/capas.spec.ts`.

## Consecuencias

- No es posible consultar la base sin pasar por el runner que fija tenant dentro de la transacción.
- Los tests de reglas no necesitan levantar HTTP.
- Los controllers quedan finos y uniformes para generar contrato.
- Agregar una regla de capas exige actualizar el lint y el test de arquitectura en el mismo cambio.

## Alternativas descartadas

- Lógica en controllers: difícil de testear y fácil de duplicar.
- Active Record o entities de ORM con lógica: acopla dominio al ORM.
- Hexagonal completa con puertos para todo: sobrecosto alto para el volumen previsto. Se reserva interfaz solo para proveedores externos.
- dependency-cruiser: agrega una dependencia para el mismo resultado que el test propio.
