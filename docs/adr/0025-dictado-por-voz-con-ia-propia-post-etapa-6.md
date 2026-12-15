# ADR 0025 — Dictado por voz con IA propia después de la etapa 6

- Estado: aceptada
- Fecha: 2026-12-14

## Contexto

En la reunión del 2026-12-13 el Colegio pidió dejar el dictado de la historia clínica para una etapa futura. La función es sensible porque el audio y la transcripción pueden contener datos de salud, protegidos como datos sensibles por la Ley 25.326 y como información clínica confidencial por la Ley 26.529.

La historia clínica de la etapa 4 es append-only e inmutable una vez cerrada. Cualquier texto generado por IA debe entrar por ese mismo régimen y con autoría profesional humana. Además, conectar servicios de IA exige guardar credenciales de cada profesional sin exponerlas ni convertirlas en un secreto institucional compartido.

Quedaban dos alternativas principales: una suscripción institucional centralizada o el modelo «trae tu propia IA», donde cada profesional contrata y conecta su servicio. La reunión eligió la segunda y ubicó la función después de la etapa 6. El costo queda fuera del repositorio: requiere un servicio pago, a definir por separado.

## Decisión

- El dictado por voz de la historia clínica será la **etapa 7**, planificada para después de la etapa 6. No se implementa hasta su aprobación expresa.
- Se adopta el modelo **«trae tu propia IA»**: cada profesional conecta y paga su propia suscripción del servicio de IA soportado. No se crea una credencial institucional compartida ni una suscripción del Colegio para todos los profesionales.
- La salida de IA es siempre un **borrador**. Nada entra a la historia clínica sin revisión y confirmación humana del profesional. La IA no diagnostica ni registra por sí sola.
- El texto confirmado entra por el flujo normal de la etapa 4 y queda sujeto a sus reglas de autoría, cierre, append-only, inmutabilidad y corrección por nueva entrada o anulación.
- Las credenciales del profesional se cifran en reposo siguiendo el patrón de cifrado envelope ya adoptado para integraciones sensibles en [ADR 0019](0019-google-calendar-por-profesional-y-cifrado-de-tokens.md) y en el [anexo de Google Calendar](../specs/etapa-2-anexo-google-calendar.md#8-cifrado-de-tokens). Nunca se exponen por API, logs, auditoría ni frontend; deben admitir rotación, revocación y eliminación del material operativo.
- Los permisos planificados son `integracion_ia.conectar` y `dictado.usar`, ambos con alcance **Prof Propio**. Ningún rol institucional accede a credenciales, audio, transcripciones ni borradores.
- La auditoría es obligatoria pero sin audio, transcripción, contenido clínico, documento ni nombre del paciente, ni secretos.
- Antes de implementar se debe evaluar la transferencia de datos al procesador de IA y el consentimiento del paciente. Quedan abiertas **PA-7.1** —servicio de IA para el dictado— y **PA-7.2** —consentimiento del paciente para el dictado—.
- Como decisión de diseño propuesta para la spec final, la plataforma no retiene el audio una vez transcrito; si el proveedor exige copia temporal, debe ser cifrada, inaccesible por API y con retención mínima configurable.
- El detalle funcional y de seguridad queda en la [spec de la etapa 7](../specs/etapa-7-dictado-por-voz-con-ia-propia.md).

## Consecuencias

- No hay implementación, endpoints, migraciones, workers ni almacenamiento de audio en el entregable actual.
- La etapa 7 depende de la etapa 4 implementada y de la aprobación posterior a la etapa 6.
- La selección del proveedor queda postergada hasta PA-7.1; no se asume un proveedor ni un tipo de credencial concreto.
- El uso con pacientes reales queda bloqueado hasta cerrar PA-7.2 y completar la evaluación legal y de privacidad del procesador.
- La necesidad de cifrado envelope agrega una dependencia operativa de KMS o secret manager para producción, equivalente a la ya reconocida para integraciones con credenciales de terceros.
- La carga manual de la historia clínica sigue siendo el camino base; una falla del servicio de IA no puede impedir el registro clínico ni alterar historias existentes.
- Cualquier cambio que permita entrada automática de texto de IA sin revisión humana, exposición de credenciales o retención amplia de audio sería una regresión de seguridad/privacidad y exigiría una ADR nueva.
