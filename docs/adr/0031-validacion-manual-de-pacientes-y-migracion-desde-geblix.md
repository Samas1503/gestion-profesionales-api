# ADR 0031 — Validación manual de pacientes y migración completa desde Geblix

- Estado: aceptada como decisión de producto; implementación y operación de migración pendientes
- Fecha: 2026-12-26

## Contexto

La iteración especificada de pacientes de la agenda incluía un código de acceso único y una posible validación automática cuando el paciente verificaba el OTP del portal. PA-2.12 preguntaba quién valida organizativamente a los pacientes. En paralelo, la adopción de la agenda frente a Geblix no estaba cerrada y la documentación admitía convivencia o doble carga operacional.

## Decisión

- PA-2.12 queda cerrada: los pacientes los valida manualmente cada profesional cuando el paciente ya sacó turno usando WhatsApp. El flujo canónico es: reserva por WhatsApp/chatbot → turno asignado a un profesional → el profesional que atiende ese turno valida manualmente al paciente dentro de su propia relación de agenda.
- El OTP de WhatsApp sigue siendo verificación técnica de posesión del canal/contacto y puerta del portal de autogestión. No reemplaza la validación organizativa ni emite por sí solo el código de acceso.
- `paciente.validar` sigue siendo un permiso conceptual especificado y todavía inexistente en la matriz implementada. Cuando se implemente la iteración, debe incorporarse con `profesional` en alcance propio; secretaría, administración y demás roles no quedan habilitados por esta decisión salvo una expansión futura explícita. Esa posible expansión queda como PA-2.15, sin efectos actuales.
- La adopción frente a Geblix queda cerrada en lo conceptual: no se convive con Geblix como estado objetivo; se migra completamente a este sistema. Cualquier superposición acotada durante el corte es transición operativa, no convivencia de producto.
- Siguen abiertos solo los insumos operativos reales de migración: fecha de corte, existencia/formato del export, mapeo/verificación de pacientes y turnos históricos. La cuestión de historias clínicas de Geblix pertenece a la etapa 4 y no se mezcla con esta decisión de agenda.

## Consecuencias

- No hay endpoint, pantalla ni permiso implementado de validación manual. La documentación vigente debe distinguir objetivo y runtime.
- El código de acceso único se emite o conserva recién cuando existe validación manual; su uso posterior sigue pasando por el portal OTP ya implementado.
- Los turnos nuevos nacen en esta agenda y la base de este sistema es la fuente de verdad después del corte. No se promete migración histórica sin export verificable.
- `docs/migracion-de-datos.md` queda como referencia operativa de la migración y no autoriza cargas automáticas sin conciliación.

## Alternativas descartadas

- **Validación automática por OTP como validación organizativa:** prueba posesión del canal, no la revisión del profesional decidida por el responsable.
- **Convivencia permanente con Geblix:** mantiene doble carga, inconsistencias de agenda y dos fuentes de verdad.
- **Validación por secretaría/administración sin decisión expresa:** no está autorizada por esta decisión y el permiso permanece denegado/`a_definir` para esos roles.
