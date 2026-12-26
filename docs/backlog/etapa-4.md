# Backlog — Etapa 4, historia clínica

Estado al 2026-12-26: **núcleo implementado en la rama `feat/etapa-4-historia-clinica`** (PR abierta contra `dev`, sin mergear ni desplegar). La implementación cubre historias, entradas append-only con corrección por referencia, encuentros con guardado parcial y cierre transaccional (cascada esquema → firma → invariante CIE-10), materialización por lista blanca `nucleo_destino` (incluida la clasificación estructurada de diabetes en `hc_antecedentes`), afecciones como linaje de eventos con marcas del mapa corporal, plantillas versionadas con publicación transaccional y overlay de obligatoriedad, consentimientos informados append-only y catálogos clínicos con ajustes del tenant. El inicio de atención desde turno es idempotente y transaccional según RN-4.22. El anexo C (códigos internos de afecciones) no se implementó: sigue bloqueado por PA-4C.10. Las preguntas PA-4.x/PA-4A.x/PA-4B.x/PA-4C.x permanecen abiertas para el responsable; la implementación tomó las decisiones técnicas que la propia spec habilitaba (búsqueda exacta por documento vía funciones `SECURITY DEFINER` auditadas según la sección 6.8, núcleo estrictamente append-only sin mecanismo de anulación porque no hay endpoints de anulación en esta oleada).

## Antes de implementar

- [x] Releer la spec vigente del núcleo y los anexos antes de escribir migraciones o endpoints; no usar la migración inicial como diseño completo.
- [ ] Cerrar las preguntas clínicas y legales PA-4.x, PA-4A.x, PA-4B.x y PA-4C.x que condicionan plantillas, anatomía, exportación, cifrado, auditoría de lecturas y validación profesional.
- [ ] Resolver PA-4.11 (obligatoriedad y circuito de captura/actualización de la clasificación de diabetes) antes de endurecer la plantilla más allá de la mecánica ya especificada.
- [ ] Realizar la validación con podólogos matriculados expertos de PA-4.12 antes de incorporar descripciones de afecciones o ajustes clínicos del mapa; incluye la cobertura de códigos para cierre obligatorio y la convivencia de la marca interna 13 con la clasificación estructurada de diabetes. PA-4.12 (validación clínica transversal) no se confunde con PA-4A.12 (solo la decisión sobre zona propia de tobillo): una no cierra la otra.
- [ ] Validar con la profesional de referencia las plantillas, el mapa corporal, los símbolos internos y la anatomía del prototipo.
- [ ] Resolver PA-4.13 antes de implementar búsqueda/alta clínica de pacientes: el `GET /v1/pacientes` productivo ya pertenece a la agenda y tiene otra semántica.
- [x] Confirmar contra la etapa 2 implementada los estados de turno y la lectura de `turnos.paciente_id` según la [sección 16 de la spec de etapa 2](../specs/etapa-2-agenda-de-turnos.md#16-actualización-2026-12-14--reunión-del-1312-con-el-colegio); la etapa 2 no modela hoy ausencia ni estado `atendido`, y el inicio de atención no los inventa.
- [ ] Investigar la novedad de Geblix y conocer el export real antes de prometer migración de historias.
- [ ] Cerrar PA-4.6: tratamiento clínico de adjuntos/fotos (cifrado fino, retención y revocación) antes de implementarlos; Cloudflare R2 ya es el almacén transversal productivo.
- [ ] Decidir en la migración definitiva el mecanismo de anulación del núcleo (UPDATE de metadatos con `anulado_por` o fila correctora con referencia inversa), porque la spec lo deja explícito como decisión técnica pendiente.
- [x] Completar el DDL definitivo de `historias_clinicas`, `entradas_historia` y `fichas_graficas`: no existen en migraciones vigentes y su `CREATE TABLE` completo no quedó reproducido en la spec; los `ALTER` de referencia no alcanzan para implementar.
- [x] Definir bajo ADR 0020 la ubicación física y el modelo de referencias de las tablas «base de plataforma» del anexo B (`tenant_id` nulo) antes de escribir la migración; el SQL de la spec es de referencia y no debe copiarse tal cual.
- [x] Reconciliar la matriz preparatoria con la interfaz común de permisos antes de cualquier endpoint: hoy existen `historia.crear/actualizar` y `entrada_historia.*`, pero la spec usa `historia.escribir/exportar`, `consentimiento.*`, `plantilla_hc.*`, `catalogo_hc.ajustar` y `afeccion_interna.*`; la migración de implementación debe eliminar redundancias y prohibir edición/borrado clínico.

## Implementación pendiente

- [x] Crear y leer la historia de los pacientes del profesional autenticado.
- [x] Implementar `POST /v1/turnos/{turnoId}/atencion` con idempotencia, una sola transacción, unicidad de `encuentros.turno_id`, validación de paciente/profesional contra el turno y resolución explícita o unívoca de la plantilla.
- [x] Guardar la ficha con la zona afectada en esa historia.
- [x] Implementar el catálogo cerrado `clasificacion_diabetes`, su pregunta de plantilla, la materialización en `hc_antecedentes` y la lectura derivada `clasificacionDiabetes` sin auditar el valor; incluye la guarda de los cuatro códigos como dominio reservado (sin reuso por tenants ni por otros campos con destino a `hc_antecedentes`).
- [x] Implementar la lista blanca de proyecciones `nucleo_destino` por tipo de campo (RN-4B.16): texto libre solo anota (`observacion`/`motivo`) o proyecta fila única en tablas de texto libre, y nunca crea filas de `hc_antecedentes`.
- [x] Endurecer el cierre de encuentros con al menos un diagnóstico CIE-10 asignable y la validación de publicación de plantillas sin campo CIE-10, con precedencia de errores determinística (`RESPUESTAS_INCOMPLETAS` por esquema antes que `DIAGNOSTICO_CIE10_FALTANTE` por dominio).
- [x] Permitir zona/lateralidad opcionales en el valor `cie10` y materializarlas en `hc_diagnosticos` sin inferencias anatómicas.
- [x] Implementar `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas` como capa CIE-10 mínima, paginada y separada de las marcas internas del anexo C. El impacto corporal amplio no se implementa acá: pertenece a la [etapa 8](../specs/etapa-8-simulador-3d-ampliado.md).
- [x] Mantener la RLS que impide leer la historia de otro profesional y verificar que agenda/turnos no expongan `encuentroId` ni datos clínicos.
- [x] Implementar el núcleo relacional y las plantillas versionadas según la spec vigente, sin copiar Geblix entero.
- [x] Incorporar funciones de a una, con auditoría de lectura/escritura y minimización de datos clínicos.
- [x] Actualizar `docs/openapi/v1.yaml` en el PR de implementación con las operaciones y schemas nuevos.
- [ ] Recién migrar historias de Geblix cuando se conozca el export y la novedad mencionada para enero.

Criterios: [etapa 4](../roadmap/etapa-4-historia-clinica.md) y [spec](../specs/etapa-4-historia-clinica.md).
