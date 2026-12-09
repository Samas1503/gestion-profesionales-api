# 08 — Etapa 6: cuotas y auditoría de pagos (planificada)

Estado: **Etapa 6 – planificada. No implementar hasta su aprobación (~1 año).**  
Fecha: 2026-12-08.

Estos diagramas se movieron desde las etapas 5 (D14 de secuencias, D27 de estados y los casos de uso de cuotas de D7). Son un plan: no hay endpoints en `v1`, ni seeds, ni registros de pagos de cuotas. Spec: [etapa 6](../specs/etapa-6-cuotas-y-auditoria.md). El alcance de la auditoría de valores depende de PA-6.2: hasta que se resuelva, nada guarda montos en `auditoria`.

## D36 — Casos de uso de cuotas (planificado)

```mermaid
flowchart LR
  subgraph S["Sistema (Etapa 6 – planificada)"]
    CU61([Registrar cuota])
    CU62([Cambiar estado de cuota])
    CU63([Consultar cuotas por matriculado])
  end
  TES[/Tesorería/] --> CU61
  TES --> CU62
  TES --> CU63
```

## D35 — Registro de cuota con auditoría (planificado)

```mermaid
sequenceDiagram
  autonumber
  actor T as Tesorería
  participant API as API NestJS
  participant DB as Neon Postgres
  participant LOG as Logs

  Note over T,LOG: Etapa 6 – planificada. No existe en v1 ni se implementa hasta su aprobación.
  T->>API: registrar cuota (ruta a definir en la etapa 6)
  API->>DB: BEGIN + contexto RLS tesorería
  API->>DB: INSERT cuota
  alt cuota repetida por profesional y período
    DB-->>API: unique violation
    API->>DB: ROLLBACK
    API-->>T: 409
  else alta válida
    API->>DB: INSERT auditoria cuota.registrar
    API->>DB: COMMIT
    API-->>T: 201
  end
  T->>API: cambiar estado de la cuota
  API->>DB: BEGIN + contexto RLS tesorería
  API->>DB: UPDATE cuota solo campos recibidos
  API->>DB: INSERT auditoria cuota.cambiar_estado
  API->>DB: COMMIT
  API-->>T: 200
  API->>LOG: línea JSON de request sin cuerpo
  Note over DB,LOG: Qué se audita de cada cuota (nombres de campo o también valores) lo decide PA-6.2. Nunca en logs.
```

## D27 — Estados de la cuota (planificado)

```mermaid
stateDiagram-v2
  [*] --> pendiente : alta por tesorería
  pendiente --> pagada : cambio de estado por tesorería
  pagada --> pendiente : cambio de estado por tesorería
  note right of pendiente
    Etapa 6 – planificada.
    Cada cambio se audita según PA-6.2.
  end note
```
