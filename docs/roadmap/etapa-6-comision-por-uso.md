# Etapa 6 — Comisión por uso del sistema

Estado: **planificada, no implementar hasta su aprobación (~1 año después de la puesta en marcha).**

Decisión del responsable del 2026-12-08: lo que queda para una sexta etapa es la comisión que cobra el desarrollador por el uso del sistema. Las cuotas que pagan los asociados siguen en la [etapa 5](etapa-5-gestion-economica.md).

## Objetivo previsto

Cuando se apruebe, administrar contratos de plataforma semestrales o anuales con cada institución y emitir bajo cada contrato una factura mensual con una línea por asociado activo del mes. Un asociado activo es cada usuario que tiene acceso al sistema y está validado por su institución. El monto mensual por asociado es un campo configurable del contrato. Es una suscripción de plataforma por asociado activo y se aplica a cada institución que use el sistema. No es la cuota del Colegio (etapa 5).

El reporte entre instituciones lo consulta solo el administrador de la plataforma. Cada institución, a través de presidencia, secretaría, tesorería y el administrador de la institución, ve en solo lectura sus propios contratos y facturas mensuales; toda consulta queda auditada.

## Alcance previsto

- Diseño conceptual completo: contratos de plataforma, facturas mensuales con detalle por asociado, solicitudes de alta de socios, conteo cross-tenant, cobro por Mercado Pago (planificado) y reporte para el administrador de la plataforma.
- Sin implementación: no hay tablas comerciales ni endpoints productivos. Los endpoints del contrato son propuestos en la spec y, cuando corresponda, entrarán primero con `x-implementado: false`. Sin porcentajes, importes, precios ni condiciones contractuales en el repositorio.

Detalle, historias de usuario conceptuales, permisos, contrato propuesto, reglas, criterios y preguntas PA-6.9 a PA-6.15 en la [spec de la etapa 6](../specs/etapa-6-comision-por-uso.md).
