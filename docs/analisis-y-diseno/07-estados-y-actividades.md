# 07 — Estados y actividades

Estado: diseño documentado.  
Fecha: 2026-12-08.

## Turno

```mermaid
stateDiagram-v2
  state "Libre (conceptual, no persistido)" as Libre
  [*] --> nuevo : reserva creada
  nuevo --> confirmado : Confirmo válido / RN-2.10
  nuevo --> cancelado : cancelación / RN-2.9
  confirmado --> cancelado : cancelación / RN-2.9
  nuevo --> nuevo : reprogramar vuelve a nuevo
  confirmado --> nuevo : reprogramar vuelve a nuevo
  cancelado --> [*] : terminal
  note right of Libre
    Hueco calculado del horario sin ocupación.
    No existe como valor persistido.
  end note
  state "Reservado (en el enum, sin transición hasta cerrar la pregunta existente Nuevo/Reservado)" as Reservado
  note right of Reservado
    Sin transición definida hacia este estado (RN-2.9).
    Diferencia entre Nuevo y Reservado: pregunta existente en preguntas abiertas, sección Turnos.
  end note
```

## Cuota

```mermaid
stateDiagram-v2
  [*] --> pendiente : alta por tesorería
  pendiente --> pagada : PATCH tesorería
  pagada --> pendiente : PATCH tesorería
  pendiente --> pendiente : cambio de monto
  pagada --> pagada : cambio de monto
  note right of pendiente
    Cada cambio de estado o monto se audita
    con anterior y nuevo solo para esos campos.
  end note
```

## Matrícula / estado de habilitación

```mermaid
stateDiagram-v2
  [*] --> pendiente : alta sin estado
  pendiente --> habilitado : PATCH presidencia o secretaría
  habilitado --> no_habilitado : PATCH presidencia o secretaría
  no_habilitado --> habilitado : PATCH presidencia o secretaría
  pendiente --> no_habilitado : PATCH presidencia o secretaría
  note right of habilitado
    Sin borrado de legajo.
    PA-1.6 decide si la credencial se revoca
    automáticamente al pasar a no_habilitado.
  end note
```

## Credencial

```mermaid
stateDiagram-v2
  [*] --> vigente : emitida
  vigente --> revocada : revocación manual o nueva emisión
  revocada --> [*] : histórica sin reutilización de token
  note right of vigente
    Emitir otra credencial revoca la vigente
    en la misma transacción.
  end note
```

## Notificación

```mermaid
stateDiagram-v2
  [*] --> pendiente : programada
  pendiente --> enviada : proveedor acepta
  pendiente --> pendiente : error transitorio y reintento con backoff
  pendiente --> fallida : tope de reintentos
  pendiente --> cancelada : turno cancelado o sin destino
  fallida --> [*]
  enviada --> [*]
  cancelada --> [*]
```

## Afección

```mermaid
stateDiagram-v2
  [*] --> vigente : evento registrada
  vigente --> vigente : evento actualizar
  vigente --> resuelta : evento resolver
  vigente --> anulada : evento anular
  note right of vigente
    El estado se deriva del último evento.
    Nada se edita ni se borra: se agregan eventos.
  end note
```

## Actividad: importación conciliada de legajos

```mermaid
flowchart TD
  A["CSV y adjuntos fuera del repo"] --> B["Ejecutar simulación"]
  B --> C["Generar reporte de conflictos fuera del repo"]
  C --> D{"Conflictos"}
  D -->|"sí"| E["Registrar resoluciones con regla y evidencia"]
  E --> F{"Resoluciones completas"}
  F -->|"no"| G["Abortar sin cambios en base"]
  F -->|"sí"| H["Aplicar en una transacción"]
  D -->|"no"| H
  H --> I{"Conteos válidos"}
  I -->|"sí"| J["Commit lógico y auditoría de importación"]
  I -->|"no"| K["Rollback total"]
```

## Actividad: barrido de recordatorios

```mermaid
flowchart TD
  A["Cron o worker interno"] --> B["Llamar app.notificaciones_vencidas"]
  B --> C["runSistema abre transacción"]
  C --> D["SELECT FOR UPDATE SKIP LOCKED"]
  D --> E{"Hay notificación"}
  E -->|"no"| F["Termina"]
  E -->|"sí"| G["Enviar por proveedor"]
  G --> H{"Resultado"}
  H -->|"aceptada"| I["Marcar enviada y enviada_en"]
  H -->|"transitorio"| J["Reprogramar con backoff e intentos"]
  H -->|"permanente o tope"| K["Marcar fallida sin datos innecesarios"]
  I --> L["Commit"]
  J --> L
  K --> L
```

## Actividad: cálculo de disponibilidad

```mermaid
flowchart TD
  A["Profesional y rango de fechas"] --> B["Leer horarios"]
  B --> C["Leer ocupaciones de agenda"]
  C --> D["Para cada día y franja"]
  D --> E["Generar huecos de duración configurada"]
  E --> F["Descartar pasado según zona horaria"]
  F --> G["Descartar huecos con ocupación solapada"]
  G --> H["Descartar días completos"]
  H --> I["Devolver huecos exactos ordenados"]
```

## Factura de plataforma (planificada, etapa 6)

> **Planificada — no implementar hasta su aprobación (~1 año).** Estados propuestos; se ajustan a los que devuelva Mercado Pago al configurar la integración.

```mermaid
stateDiagram-v2
  [*] --> pendiente: factura mensual emitida
  pendiente --> en_proceso: pago iniciado en Mercado Pago
  en_proceso --> pagada: webhook aprobado
  en_proceso --> rechazada: webhook rechazado
  rechazada --> en_proceso: nuevo intento de pago
  pendiente --> vencida: pasa el vencimiento sin pago
  pendiente --> anulada: anulación por el administrador de plataforma
  pagada --> [*]
  anulada --> [*]
```

## Actividad: conteo mensual de asociados activos (planificada, etapa 6)

> **Planificada — no implementar hasta su aprobación (~1 año).** Decidido el 2026-12-08: el conteo se hace siempre dentro de la primera semana de cada mes, con el estado en el momento de la corrida.

```mermaid
flowchart TD
  A["Día 1 a 7 del mes, zona horaria del tenant"] --> B{"¿Factura del mes ya emitida?"}
  B -->|"sí"| C["No se vuelve a contar: la foto no cambia"]
  B -->|"no"| D["Leer usuarios con acceso al sistema"]
  D --> E["Quedarse con los que tienen validación vigente (administrador de la institución o secretaría)"]
  E --> F["Guardar foto del mes y contado_en"]
  F --> G["Auditar la corrida"]
  G --> H["Altas después de la corrida: entran el mes siguiente"]
  G --> I["Bajas después de la corrida: siguen en la factura del mes"]
```

## Solicitud de alta de socio (planificada, etapa 6)

> **Planificada — no implementar hasta su aprobación (~1 año).** `administrador_institucion` pide; `administrador_plataforma` resuelve. Regla de corte decidida el 2026-12-08: la solicitud se puede enviar en cualquier momento y el socio obtiene acceso al aprobarse; si la aprobación es hasta el día de corte del contrato (`dia_corte_altas`, por defecto 15) inclusive, se cobra un mes completo como línea `alta_extraordinaria` en la factura siguiente; si es después, se factura desde el conteo mensual siguiente.

```mermaid
stateDiagram-v2
  [*] --> pendiente: administrador_institucion pide el alta
  pendiente --> aprobada: administrador_plataforma aprueba
  pendiente --> rechazada: administrador_plataforma rechaza con motivo
  pendiente --> anulada: administrador_institucion anula
  aprobada --> [*]
  rechazada --> [*]
  anulada --> [*]
```

```mermaid
flowchart TD
  A["administrador_institucion envía solicitud de alta de un socio"] --> B["Solicitud pendiente; auditoría del tenant"]
  B --> C{"administrador_plataforma revisa"}
  C -->|"rechaza"| D["Rechazada con motivo; auditoría de plataforma"]
  C -->|"aprueba"| E["Aprobada: el socio obtiene acceso"]
  E --> F["Auditoría de plataforma"]
  F --> K{"¿Día de aprobación del mes, zona horaria del tenant?"}
  K -->|"hasta el día de corte inclusive, por defecto 15"| L["Línea alta_extraordinaria de un mes completo en la factura siguiente"]
  K -->|"después del día de corte"| M["Sin línea extra: se factura desde el conteo mensual siguiente"]
  L --> G["Conteos mensuales siguientes, días 1 a 7"]
  M --> G
  G --> H{"¿Acceso, validación vigente y alta aprobada?"}
  H -->|"sí"| I["Línea conteo_mensual del socio en la factura"]
  H -->|"no"| J["No cuenta ese mes; se revisa en la corrida siguiente"]
```

## Actividad: qué usuarios cuentan como socios activos (planificada, etapa 6)

> **Planificada — no implementar hasta su aprobación (~1 año).** Decidido el 2026-12-08: el personal administrativo no es necesariamente un socio activo; lo designa directamente `administrador_institucion`, sin solicitud ni aprobación de plataforma, y no se factura salvo que la persona también sea socia.

```mermaid
flowchart TD
  A["Usuario con cuenta en la institución"] --> B{"¿Tiene acceso al sistema?"}
  B -->|"no"| Z["No cuenta"]
  B -->|"sí"| C{"¿Validación vigente de la institución?"}
  C -->|"no"| Z
  C -->|"sí"| D{"¿Solicitud de alta de socio aprobada?"}
  D -->|"no"| E["Cuenta de personal u otro usuario sin alta: no cuenta ni se factura"]
  D -->|"sí"| F["Socio activo: línea en la factura mensual"]
  G["administrador_institucion designa rol de personal"] --> H["Membresía con rol de personal; auditoría del tenant"]
  H -.-> D
```
