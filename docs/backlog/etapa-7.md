# Backlog — Etapa 7, dictado por voz de la historia clínica con IA propia (planificada)

Estado al 2026-12-24: **planificada, no iniciada**. No implementar hasta la aprobación de la etapa. La reunión del 2026-12-13 la ubicó después de la etapa 6. No hay endpoints implementados, migraciones, workers, almacenamiento de audio ni integración real con servicios de IA.

## Decisiones de diseño ya cerradas

- [x] Ubicación en el roadmap: etapa futura posterior a la etapa 6.
- [x] Modelo de provisión: «trae tu propia IA»; cada profesional conecta y paga su propia suscripción. Requiere un servicio pago, a definir por separado.
- [x] No se usa una suscripción institucional compartida ni una credencial del Colegio para todos.
- [x] La transcripción llega como borrador; nada entra a la historia oficial sin revisión y confirmación humana.
- [x] El contenido confirmado queda sujeto a la inmutabilidad append-only de la etapa 4.
- [x] Permisos fijados: `integracion_ia.conectar` y `dictado.usar`, ambos `Prof Propio`.
- [x] Las credenciales del profesional deben cifrarse en reposo siguiendo el patrón envelope ya adoptado por el repo para integraciones sensibles; nunca se exponen por API.
- [x] Auditoría obligatoria sin audio, transcripciones, contenido clínico ni secretos.

## Trabajo preliminar pendiente

- [ ] Cerrar PA-7.1: servicio o servicios de IA soportados, credenciales, sincronía, retención, ubicación de datos, subprocessors, uso para entrenamiento, seguridad y evaluación contractual.
- [ ] Cerrar PA-7.2: consentimiento del paciente para dictado/procesamiento, texto, canal, evidencia, revocación y menores/responsables.
- [ ] Validar la propuesta de retención de audio: no retenerlo una vez transcrito; si el proveedor exige copia temporal, cifrada, inaccesible por API y con retención mínima configurable.
- [ ] Definir ciclo de vida de borradores no confirmados o descartados con criterio de minimización.
- [ ] Definir custodia de claves de producción, rotación y revocación antes de cualquier credencial real.
- [ ] Esperar la implementación de la etapa 4 y revalidar el diseño contra su modelo final de encuentros/borradores.
- [ ] Recién después escribir contrato final, modelo de datos, migraciones, endpoints implementados, worker si corresponde y tests RLS/privacidad.

Criterios: [etapa 7](../roadmap/etapa-7-dictado-por-voz-con-ia-propia.md) y [spec](../specs/etapa-7-dictado-por-voz-con-ia-propia.md).
