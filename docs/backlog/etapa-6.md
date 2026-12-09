# Backlog — Etapa 6, comisión por uso del sistema (planificada)

No iniciar hasta la aprobación de la etapa (~1 año después de la puesta en marcha). No hay issues abiertos ni tareas de implementación.

- [x] Definir qué se entiende por uso del sistema (PA-6.1, resuelta: suscripción de plataforma por asociado activo, por tenant) y quién consulta el reporte (PA-6.2, resuelta: solo el administrador de la plataforma).
- [x] Definir el usuario activo (PA-6.3, resuelta: quien tiene acceso al sistema y está validado por su institución), el período (PA-6.4, resuelta: contrato semestral o anual con monto mensual por asociado, facturación mensual), el medio de cobro (PA-6.5, resuelta: Mercado Pago a la cuenta del responsable, integración planificada) y la visibilidad del tenant (PA-6.7, resuelta: la institución ve sus contratos y facturas mensuales con el detalle por asociado; `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion`, solo lectura).
- [x] Cerrar PA-6.6 (resuelta: roles en la base de datos, tabla `roles_plataforma` sin `tenant_id`) y PA-6.8 (resuelta: tabla aparte `auditoria_plataforma`, misma estructura que `auditoria`, `tenant_id` opcional).
- [x] Definir quién valida el registro de un usuario (`administrador_institucion` planificado o `secretaria`), el momento del conteo (días 1 a 7 de cada mes, estado en el momento de la corrida) y que toda consulta a contratos y facturas quede auditada.

- [x] Visibilidad del administrador de la institución (2026-12-08): `administrador_institucion` también ve contratos y facturas de su institución, solo lectura y auditado.
- [x] Solicitudes de alta de socios (2026-12-08): las pide `administrador_institucion` y las resuelve `administrador_plataforma`; activo = solicitud aprobada + validación vigente + acceso. Fecha efectiva a confirmar al aprobar la etapa.
- [x] Personal administrativo (2026-12-08): designado directamente por `administrador_institucion`, sin solicitud ni aprobación de plataforma; no cuenta ni se factura salvo que también sea socio.

Criterios: [etapa 6](../roadmap/etapa-6-comision-por-uso.md).
