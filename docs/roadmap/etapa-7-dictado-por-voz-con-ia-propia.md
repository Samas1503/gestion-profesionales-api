# Etapa 7 — Dictado por voz de la historia clínica con IA propia

Estado al 2026-12-24: **planificada, no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

Decisión de la reunión del 2026-12-13: el dictado de la historia clínica se evalúa después de la etapa 6, con la IA propia de cada profesional. Cada profesional conecta y paga su propia suscripción del servicio soportado; el costo se documenta solo como «requiere un servicio pago, a definir por separado». Ver [ADR 0025](../adr/0025-dictado-por-voz-con-ia-propia-post-etapa-6.md).

## Objetivo previsto

Cuando se apruebe, permitir que el profesional dicte durante o después del encuentro y reciba una transcripción como borrador revisable dentro del flujo de la historia clínica. Ninguna salida de IA entra a la historia oficial sin revisión y confirmación humana; una vez cerrada según la etapa 4, el contenido confirmado queda append-only e inmutable.

Las credenciales del profesional se cifran en reposo siguiendo el patrón envelope ya adoptado para integraciones sensibles, nunca se exponen por API y se revocan o rotan de forma controlada. Todo queda auditado sin audio, transcripciones ni contenido clínico.

## Alcance previsto

- Solo a nivel funcional: conexión de IA propia, dictado, transcripción como borrador, revisión/confirmación humana, privacidad, consentimiento del paciente y auditoría.
- Sin endpoints, migraciones, workers, almacenamiento de audio ni integración real por ahora.
- Sin montos ni condiciones comerciales en el repositorio.
- Pendiente: PA-7.1 servicio de IA para el dictado y PA-7.2 consentimiento del paciente.

Detalle en la [spec de la etapa 7](../specs/etapa-7-dictado-por-voz-con-ia-propia.md).
