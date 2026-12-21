# 05 — Arquitectura en capas

Estado: diseño documentado.  
Fecha: 2026-12-08.

Basado en [ADR 0007](../adr/0007-arquitectura-mvc-en-capas.md) y RN-0.1 a RN-0.5.

## Módulo de ejemplo: profesionales

```mermaid
classDiagram
class ProfesionalesController {
  create(dto)
  update(id, dto)
  list(query)
}
class ProfesionalesService {
  crear(dto)
  actualizar(id, dto)
  listar(query)
}
class ProfesionalesRepository {
  insert(trx, datos)
  update(trx, id, datos)
  findPage(trx, query)
}
class ProfesionalAlta
class ProfesionalCambios
class ProfesionalDetalle
class ProfesionalEntity
class ProfesionalMapper {
  toDetalle(entity)
}
class TransactionRunner {
  runEnTenant(ctx, fn)
}
class AuthGuard
class RolesGuard
class ProblemDetailsFilter
class ErrorDeDominio

ProfesionalesController --> ProfesionalesService : llama
ProfesionalesController --> ProfesionalAlta : recibe
ProfesionalesController --> ProfesionalCambios : recibe
ProfesionalesController --> ProfesionalDetalle : devuelve
ProfesionalesService --> TransactionRunner : abre transacción
ProfesionalesService --> ProfesionalesRepository : usa con trx
ProfesionalesService --> ErrorDeDominio : lanza
ProfesionalesRepository --> ProfesionalEntity : devuelve
ProfesionalMapper --> ProfesionalDetalle : construye
ProfesionalMapper --> ProfesionalEntity : lee
AuthGuard --> ProfesionalesController : protege antes
RolesGuard --> ProfesionalesController : autoriza antes
ProblemDetailsFilter --> ErrorDeDominio : traduce a problem+json
```

## Dependencias prohibidas

```mermaid
flowchart LR
  C["Controller"] -. "prohibido: repository, kysely, pg, database" .-> R["Repository"]
  C -. "prohibido" .-> DB["database/"]
  S["Service"] -. "prohibido: express, HttpException, kysely, pg" .-> HTTP["HTTP"]
  R -. "prohibido: reglas de negocio" .-> DOM["Casos de uso"]
  LINT["ESLint no-restricted-imports"] --> C
  LINT --> S
  TEST["test/architecture/capas.spec.ts"] --> C
  TEST --> S
  TEST --> R
```

Un import prohibido de ejemplo hace fallar lint y `test/architecture/capas.spec.ts` (HU-0.13).

## Pipeline HTTP

```mermaid
flowchart LR
  A["Request"] --> B["helmet"]
  B --> C["CORS"]
  C --> D["Límite de body"]
  D --> E["RequestId"]
  E --> F["Logging"]
  F --> G["Throttler global"]
  G --> H["AuthGuard global"]
  H --> I["RolesGuard global"]
  I --> J["ValidationPipe global"]
  J --> K["Controller"]
  K --> L["Service y repositorio"]
  L --> M["Response"]
  K -. error .-> N["ProblemDetailsFilter global"]
  L -. error .-> N
  N --> M
```

El orden es el de RN de etapa 0. `ProblemDetailsFilter` es único y global; el log nunca incluye cuerpos, documentos, teléfonos, notas clínicas ni montos.
