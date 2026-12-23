# Backlog — Etapa 6, comisión por uso del sistema (planificada)

Estado al 2026-12-23: **planificada, no iniciada**. No implementar hasta la aprobación de la etapa. Las tablas base `roles_plataforma` y `auditoria_plataforma` ya existen en control plane y hay usuarios ficticios de desarrollo, pero no hay endpoints, contratos, facturas, cobros, solicitudes de alta de socios ni conteo/facturación.

## Decisiones de diseño ya cerradas

- [x] Definir qué se entiende por uso del sistema (PA-6.1): suscripción de plataforma por asociado activo, por tenant.
- [x] Definir quién consulta el reporte entre instituciones (PA-6.2): solo `administrador_plataforma`.
- [x] Definir el usuario activo (PA-6.3): quien tiene acceso al sistema y está validado por su institución; para contar y facturar también hace falta solicitud de alta de socio aprobada.
- [x] Definir el período (PA-6.4): contrato semestral o anual con monto mensual por asociado configurable, facturación mensual y conteo en la corrida de los días 1 a 7.
- [x] Definir el medio de cobro (PA-6.5): Mercado Pago, integración planificada y credenciales solo por entorno.
- [x] Definir la visibilidad del tenant (PA-6.7): la institución ve sus contratos y facturas mensuales con detalle por asociado; `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion`, solo lectura y auditado.
- [x] Cerrar PA-6.6: el rol de plataforma se identifica en base con `roles_plataforma`, sin `tenant_id` y fuera de `membresias`.
- [x] Cerrar PA-6.8: las acciones de plataforma se auditan aparte en `auditoria_plataforma` (tabla ya migrada; falta el flujo funcional de la etapa).
- [x] Definir quién valida el registro de usuarios: `administrador_institucion` o `secretaria`. La validación de usuarios ya existe en la fundación; el conteo y la facturación de socios activos no existen.
- [x] Visibilidad del administrador de la institución (2026-12-08): también ve contratos y facturas de su institución, solo lectura y auditado.
- [x] Solicitudes de alta de socios (2026-12-08): las pide `administrador_institucion` y las resuelve `administrador_plataforma`; activo = solicitud aprobada + validación vigente + acceso.
- [x] Altas fuera de fecha (2026-12-08): aprobación hasta el día 15 inclusive entra como `alta_extraordinaria` en la factura siguiente; después del día 15 entra desde el conteo mensual siguiente. La regla queda en `dia_corte_altas`, configurable, por defecto 15.
- [x] Personal administrativo (2026-12-08): lo designa directamente `administrador_institucion`, sin solicitud ni aprobación de plataforma; no cuenta ni se factura salvo que también sea socio.

## Implementación

No hay issues abiertos ni tareas de implementación en el entregable actual. Cuando la etapa se apruebe, primero hay que revalidar este diseño contra ADR 0020 —en particular conteo cross-tenant e iteración de schemas— y recién después escribir migraciones/endpoints de contratos, facturas, conteo, cobros y auditoría de plataforma.

Criterios: [etapa 6](../roadmap/etapa-6-comision-por-uso.md) y [spec](../specs/etapa-6-comision-por-uso.md).
