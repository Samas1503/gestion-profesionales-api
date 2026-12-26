# Preguntas abiertas

Estado revisado el **2026-12-26**. Salen de la propuesta, de las reuniones y de la operación real. Una pregunta abierta es algo que puede cambiar una decisión de producto, contrato, seguridad, legalidad u operación; una tarea simplemente pendiente va al backlog de su etapa.

Criterio de depuración de esta edición:

- las decisiones ya tomadas o capacidades ya implementadas quedan solo en la tabla final de trazabilidad;
- las preguntas abiertas se agrupan por etapa, de 0 a 10;
- cuando una infraestructura transversal ya está elegida pero falta una regla de negocio, la pregunta queda en la etapa que define esa regla;
- ninguna entrada autoriza implementar una etapa planificada sin aprobación expresa.

<a id="entrega-y-proyecto"></a>
<a id="plataforma-e-infraestructura"></a>
<a id="legal-y-datos-personales"></a>

## Etapa 0 — Fundación, plataforma y operación transversal

### Producto y gobernanza

- **Titularidad del sistema y del repositorio.** Cómo se documenta y, en su caso, se transfiere al Colegio. La licencia quedó `UNLICENSED` hasta resolverlo.
- **Validación de cada etapa.** Quién, del lado del Colegio, valida formalmente cada entrega.
- **Cantidad final y conciliación de matriculados.** La importación técnica existe, pero el número final y la conciliación de planillas contradictorias se confirman fuera del repo.
- **Creación de tenants.** Hoy es una operación administrativa con el rol de migración. Falta definir el circuito gobernado para crear instituciones nuevas y quién lo aprueba/opera.

### Plataforma e infraestructura

- **PA-0.1 — Autenticación futura.** La autenticación productiva actual es propia por ADR 0028. Queda decidir si se mantiene ese camino, se agrega Google como federación complementaria de ADR 0023 o se retoma un proveedor externo/JWKS.
- **PA-0.2 — Operación serverless.** Parcialmente resuelta: API en Vercel Functions, Neon por TCP/`pg` y workers por intervalos o `POST /v1/interno/worker-tick`. Siguen abiertos store compartido de rate limit si escala, observabilidad de workers, ajuste fino del pool/timeouts y topología final de dominio/proxy.
- **PA-0.3 — Región y transferencia internacional de datos.** La región inicial de Neon se eligió por latencia, pero no cierra la base legal ni la evaluación de transferencia de la Ley 25.326 art. 12. La evaluación debe cubrir también la residencia/subprocesadores del almacenamiento de objetos.
- **PA-0.4 — Respaldo y restauración.** Retención de la ventana de restauración de Neon, respaldo lógico de largo plazo, custodia del respaldo cifrado y prueba integral Postgres + objetos.
- **PA-0.5 — Auditoría operativa.** Quién lee el log de auditoría, por qué vía, con qué permisos y cuánto tiempo se conserva.
- **PA-0.6 — Branches de Neon por PR.** Si se automatizan y cómo se custodia el secreto de API necesario.
- **PA-0.7 — Tests de propiedades.** Si se adopta `fast-check` y en qué superficies.
- **PA-0.8 — AAIP y derechos de las personas.** Inscripción de la base ante la AAIP y circuito de acceso, rectificación y supresión: responsable, canal y plazos.
- **PA-0.9 — Rate limit y p95 definitivos.** Los valores de las specs son propuestas iniciales hasta medir operación real.
- **PA-0.11 — IP compartida del frontend server-side.** Las lecturas públicas hechas desde Next comparten la IP de salida y pueden consumir el throttler `publico` como si fueran un solo cliente. Falta decidir throttler separado, caché suficiente o mecanismo de confianza entre servidores.
- **PA-0.13 — Project-per-institution en Neon.** Schema-per-institution ya está implementado y operativo. Revisar project-per-institution antes de escalar a más instituciones si hicieran falta restauración/PITR independiente, residencia regional, cómputo aislado o custodia contractual separada.
- **PA-0.16 — Google como federación complementaria.** Los matriculados ya tienen ingreso propio sin Google. Queda decidir si ADR 0023 se implementa como federación complementaria, se pospone o se descarta.
- **Recuperación/restablecimiento de contraseña.** El primer ingreso con contraseña inicial ya existe, pero no hay circuito definido ni implementado para cuando la persona la olvida: canal, verificación de identidad, expiración y operación de soporte.
- **PA-0.18 — Estado de configuración de verificación.** Si la API debe exponer un estado operativo del dominio/`urlVerificacionBase` para que el frontend distinga configuración incompleta de una falla puntual. Hoy solo existe el error `CONFIGURACION_INCOMPLETA` al emitir o leer credenciales.
- **PA-0.19 — Límites de archivos por contexto.** Si la API debe publicar tamaños y tipos admitidos por contexto o si el frontend solo orienta y el 400/413 del backend sigue siendo la verdad operativa.

Nota de numeración del cotejo: PA-0.17 quedó usada históricamente en documentación del frontend para una variante de ingreso con Google ya reemplazada; no se reasigna en backend. PA-0.18 y PA-0.19 se adoptan con el mismo significado compartido.

<a id="legajos"></a>

## Etapa 1 — Legajos digitales y credencial QR

- **PA-1.1 — Periodicidad documental.** Qué tipos de documento son anuales y cómo se calcula el faltante por año.
- **PA-1.2 — Alcance del legajo propio.** Ya están implementadas la consulta del legajo propio, la presentación documental y la autoedición de `fechaNacimiento`, `email`, `telefono` y `domicilio`. Queda abierto solo si se amplían otros campos visibles/editables.
- **PA-1.3 — Verificación pública final.** Hoy expone nombre completo, matrícula, habilitación y nombre del Colegio; falta confirmación institucional definitiva.
- **PA-1.4 — Aviso y legitimación del padrón.** Texto de aviso y base de legitimación para publicar nombre y matrícula en padrón y verificación.
- **PA-1.5 — Alta de cuentas y membresías.** Si basta la operación manual actual o hace falta un circuito de administración de usuarios/membresías.
- **PA-1.6 — Credencial al pasar a `no_habilitado`.** Si se conserva activa con verificación `habilitado=false` o se revoca al cambiar el estado.
- **PA-1.7 — Foto en credencial.** Si se usa, cómo se carga/vincula/reemplaza y si un cambio de foto regenera o invalida credenciales.
- **PA-1.8 — Campos definitivos del legajo.** Pendientes del padrón oficial completo; también definen el esquema de `datos` y los encabezados/formato definitivo de las planillas de importación.
- **PA-1.9 — Visibilidad de no habilitados/pendientes.** Si el perfil público muestra algo de esos estados o sigue respondiendo solo para habilitados.
- **PA-1.10 — Lugar de atención exacto.** Desde el 2026-12-26 quedó decidido publicar la localidad minimizada cuando se implemente PA-3.14. Queda abierto únicamente si se publica el lugar de atención exacto o completo en el perfil; hoy no se publica porque puede ser un domicilio particular.
- **PA-1.11 — Lectura de datos personales internos.** Qué roles, además de presidencia, secretaría y el propio profesional, pueden ver DNI, fecha de nacimiento y contacto. Hoy tesorería no los ve.
- **PA-1.13 — Documentos requeridos.** Lista exacta de los 15 documentos del legajo y cuáles son obligatorios; bloquea la carga documental real y el alcance exacto del bloqueo de emisión.
- **PA-1.14 — Contenido exacto de la credencial.** La pieza técnica existe; falta confirmación institucional del contenido final.
- **PA-1.15 — Tesorería en panel/exportación.** Si tesorería ve el panel operativo y la exportación CSV. Hasta cerrarse, esas celdas siguen `a_definir` y por tanto denegadas.
- **Credencial vertical.** Si además del formato horizontal implementado se imprime una credencial vertical, con qué medidas y para qué uso. No altera el contrato actual de datos.
- **Asimetría de lectura institucional.** Confirmar si es intencional que `administrador_institucion` tenga `credencial.leer` general para la galería mientras `profesional.leer` general sigue `a_definir`; la implementación actual lo permite solo como lectura de credenciales y no habilita legajos ni escrituras.

<a id="turnos"></a>

## Etapa 2 — Agenda de turnos

- **PA-2.10 — KMS/secret manager.** Proveedor y custodia de la KEK/secretos OAuth en producción. Es requisito de salida para habilitar Google Calendar real; la clave por variable de entorno solo vale para desarrollo/tests.
- **PA-2.11 — Tipos de turno.** Lista completa de tipos y duraciones, definida por el Colegio con los profesionales. La Oleada 2 está especificada, no implementada.
- **Migración total desde Geblix — detalles operativos.** Está decidido que no habrá convivencia objetivo: se migra completamente a este sistema. Siguen abiertos solo los insumos operativos de corte y migración, especialmente fecha de corte, existencia/formato del export de Geblix, mapeo y verificación de pacientes/turnos históricos.
- **PA-2.13 — Política de cancelación tardía, vencimiento e inasistencia.** Falta definir la cantidad de horas de la ventana mínima de anticipación, si cancelar y reprogramar usan la misma ventana, las consecuencias concretas de cancelación tardía/inasistencia y si la parametrización es por profesional, por institución o por institución con valor por defecto y excepción profesional. Sin importes ni penalidades económicas documentadas.
- **PA-2.14 — Semántica fina de `modificado` y regularización de `vencido`.** La propuesta documental es tratar `modificado` como estado activo persistente tras una modificación/reprogramación y `vencido` como estado excepcional cuando pasó el horario sin cierre. Falta confirmar si `modificado` debe ser realmente un estado persistente o solo evento/historial, si una modificación exige nueva confirmación y si un turno vencido puede regularizarse como realizado —y en qué ventana o por quién— sin borrar la traza de vencimiento/inasistencia.
- **PA-2.15 — Validación de pacientes por secretaría o administración.** PA-2.12 cerró únicamente la validación manual por el profesional propio. Queda sin definir si secretaría o administración institucional también podrán validar pacientes en el futuro, con qué alcance y efectos. Mientras no haya decisión expansiva, no quedan habilitadas y `paciente.validar` se documenta solo como `profesional` propio.
- **Textos y activación de mensajería.** Guion final del chatbot, plantillas de WhatsApp y aprobación/verificación operativa del proveedor antes de activar envíos reales. Esos textos deben incorporar la política de cancelación cuando PA-2.13 fije los plazos.
- **Activación de integraciones opcionales.** Si el Colegio habilita WhatsApp/chatbot y Google Calendar productivos, con qué cuentas/credenciales operativas y bajo qué runbook.

<a id="sitio-y-portal"></a>

## Etapa 3 — Portal público, cursos y eventos

- **Google Sites histórico.** Decisión operativa sobre retiro, archivo o convivencia del sitio viejo; el contenido principal ya vive en este sistema.
- **PA-3.1 — Autoridades.** Orden y campos estructurados (cargo, período) frente al contenido libre actual.
- **PA-3.2 — Fuente de normas.** Enlace a la fuente de cada norma de legislación.
- **PA-3.3 — Título en el padrón.** Si se expone un título profesional y desde qué dato.
- **PA-3.4 — Adjuntos genéricos.** Las portadas de cursos/eventos ya existen; queda decidir si hacen falta adjuntos o varias imágenes por contenido.
- **PA-3.5 — Autoinscripción.** Si habrá autoinscripción pública sin cuenta o solo carga manual más autoinscripción de matriculados con cuenta.
- **PA-3.6 — Personas externas/estudiantes.** Datos mínimos, deduplicación y acreditación de la condición de estudiante.
- **PA-3.7 — Disertantes externos.** Qué datos además del nombre de exhibición se registran y cuáles se publican.
- **PA-3.8 — Lista de espera y vacantes.** Si existe lista de espera al completarse el cupo y si las vacantes restantes se publican.
- **PA-3.9 — Costos diferenciados.** Si el costo de inscripción se diferencia por tipo de destinatario. No se documentan importes en este repo.
- **PA-3.10 — Cancelación y reintegro.** Si el inscripto puede cancelar por sí mismo y cómo se reintegra un cobro ya registrado.
- **PA-3.11 — Comprobante interno.** Numeración y formato del comprobante por cobro de inscripciones.
- **PA-3.12 — Eventos con inscripción.** Si los eventos también tienen convocatoria/inscripción o solo cursos/capacitaciones.
- **PA-3.15 — Lectores de quejas y sugerencias.** Qué roles, además de presidencia, las ven y gestionan. Hasta cerrarse, los demás roles quedan denegados.
- **PA-3.16 — Emisores y anonimato.** Quién puede enviarlas y si se oculta el autor en la visualización. La implementación actual solo admite profesionales autenticados y siempre registra autoría internamente.
- **PA-3.17 — Circuito de matriculación de recién egresados.** Documentos exactos, canal de entrega del respaldo, numeración de matrícula y retención/descarte de solicitudes.
- **PA-3.18 — Declaración jurada de lugar de atención.** El requisito funcional está decidido: cada profesional declara consultorio/s o atención a domicilio. Falta únicamente validar con el Colegio/legales el texto exacto de la declaración jurada, la modalidad de firma/aceptación exigida y el momento operativo de la primera regularización de legajos ya cargados.

<a id="historia-clínica"></a>

## Etapa 4 — Historia clínica

### Núcleo y operación clínica

- **PA-4.1 — Copia al paciente.** Cómo se atiende el pedido de copia de la historia dentro de las 48 h de la Ley 26.529: exportación desde API o circuito manual.
- **PA-4.2 — Cifrado de columnas.** Cifrado a nivel de columna de notas clínicas y custodia de claves.
- **PA-4.3 — Profesional `no_habilitado`.** Si conserva lectura/escritura de historias propias o pierde acceso.
- **PA-4.4 — Foto y teléfono del paciente.** Si van como identificadores, con qué consentimiento/minimización y en qué momento se cargan. El teléfono de contacto de reservas ya existe; la foto no.
- **PA-4.5 — Unicidad de la historia.** Si cada consultorio/profesional sostiene una historia propia o existe una historia compartida por paciente dentro del tenant.
- **PA-4.6 — Adjuntos y firmas en imagen.** Reglas clínicas de cifrado fino, retención, ciclo de borrado/anonimización y relación con la revocación de fotografías. Cloudflare R2 ya es el almacén transversal productivo; no se reabre el proveedor.
- **PA-4.7 — Acceso del paciente a su historia.** Alcance, canal y partes visibles por titularidad de la Ley 26.529. Hoy está denegado y nunca incluye el código interno de afecciones.
- **PA-4.8 — Menores y responsables.** Qué firma exige cada caso y catálogo de vínculos de responsables.
- **PA-4.9 — Evoluciones posteriores.** Si un encuentro cerrado admite evoluciones o cada evolución exige un encuentro nuevo de control.
- **PA-4.10 — Adjuntos tras revocación de fotos.** Destino de los adjuntos existentes cuando se revoca la autorización.
- **PA-4.11 — Clasificación de diabetes.** Obligatoriedad, momento, circuito de actualización y quién puede corregirla. La mecánica técnica propuesta ya existe; falta la decisión clínica.
- **PA-4.12 — Validación experta.** Validar descripciones de afecciones, correspondencia de zonas, simulador 3D y convivencia visual entre la marca interna de diabetes y la clasificación estructurada.
- **PA-4.13 — Colisión de `GET /v1/pacientes`.** Reconciliar el listado de agenda implementado (`q`, `limite`, cursor) con la búsqueda exacta proyectada para historia clínica (`documentoTipo` + `documentoNumero`) sin romper el contrato productivo.
- **Migración desde Geblix.** Qué implica la novedad de Geblix sobre historias clínicas, cómo se exportan historias/pacientes y si hay migración o convivencia.

### Anexo A — mapa corporal y afecciones CIE-10

- **PA-4A.1 — Codificación actual e interoperabilidad.** Qué codificación usa hoy la práctica de referencia y si se busca interoperar más adelante con SNOMED CT o CIE-11.
- **PA-4A.2 — Alcance anatómico.** Si se necesitan manos u otras zonas además de pie/uñas y con qué nivel de detalle.
- **PA-4A.3 — Catálogo CIE-10 inicial.** Validar qué códigos sobran y cuáles faltan.
- **PA-4A.4 — Escala de severidad.** Propia o una escala clínica reconocida.
- **PA-4A.5 — Zona inusual.** Si una zona inusual para un código bloquea o solo advierte.
- **PA-4A.6 — Informe al paciente.** Qué datos de afecciones salen en un informe entregable.
- **PA-4A.7 — Momento de registro.** Si las afecciones se registran durante la consulta con tablet o después.
- **PA-4A.8 — Auditoría de lecturas del mapa.** Política fina de auditoría de lecturas clínicas.
- **PA-4A.9 — Ejemplo visual de referencia.** Captura o descripción validada del ejemplo que no pudo relevarse.
- **PA-4A.10 — Estilo visual.** Ilustración realista/esquemática y necesidad de vista lateral; el prototipo 3D fue aprobado, pero la validación fina sigue abierta.
- **PA-4A.11 — Validación anatómica.** Validación del modelo 3D de pie/mano por la profesional de referencia.
- **PA-4A.12 — Tobillo.** Si hace falta `PIE-TOBILLO` o alcanza `PIE-RETROPIE-DORSAL`.
- **PA-4A.13 — Títulos CIE-10 en español.** Confirmar edición oficial DEIS/OPS, licencia y verificación antes de mostrar `tituloEs` como oficial.

### Anexo B — plantillas configurables

- **PA-4B.1 — Obligatoriedad clínica.** Campos obligatorios en evaluación inicial y evoluciones.
- **PA-4B.2 — Conservación.** Plazo de conservación de historias y consentimientos firmados.
- **PA-4B.3 — Autorización de fotografías.** Si es por historia, visita o foto; tiempo de conservación, renovación y si es consentimiento separado.
- **PA-4B.4 — Firma de consentimiento.** Si se firma por procedimiento o tratamiento completo, cuándo se firma respecto de la primera atención, qué pasa si la persona lo rechaza pero acepta verbalmente, qué efecto tiene una revocación sobre la atención en curso y qué revisión legal/profesional exigen los textos.
- **PA-4B.5 — Lectores de la historia.** Quién puede verla además del profesional tratante; consolida la pregunta genérica de historia compartida.
- **PA-4B.6 — Página 6 y copias.** Uso previsto de la página en blanco de la plantilla de referencia y presentación de copias impresas/PDF: marca de agua, existencia de un «original» lógico y qué se entrega fuera del sistema.
- **PA-4B.7 — Firma.** Trazo digital, papel escaneado o ambos; validez exigida.
- **PA-4B.8 — Correspondencia de zonas.** Validación de la correspondencia propuesta y zonas faltantes.
- **PA-4B.9 — Catálogos transcritos.** Corrección/completitud de antecedentes, procedimientos y alteraciones ungueales, más ítems propios del Colegio.
- **PA-4B.10 — Granularidad de procedimientos.** Si alcanza izquierdo/derecho o hace falta «ambos», dedo o zona.
- **PA-4B.11 — interoperabilidad FHIR.** Si se necesita interoperabilidad real o alcanza el mapeo documentado.
- **PA-4B.12 — Jerarquía de diagnósticos.** La obligatoriedad de al menos un CIE-10 ya está cerrada; queda validar si conviene destacar un diagnóstico principal entre varios.
- **PA-4B.13 — Menores y tutores.** Edad mínima para firmar solo y datos obligatorios del responsable.
- **PA-4B.14 — Contacto de emergencia.** Si es obligatorio para todo paciente o solo en ciertos casos.
- **PA-4B.15 — Instituciones/especialidades futuras.** Qué otras instituciones y especialidades usarían la historia genérica.
- **PA-4B.16 — Administración de catálogos compartidos.** Si los administra la plataforma o cada institución propone ítems.
- **PA-4B.17 — Numeración visible.** Si la numeración de historia es por profesional, por institución o correlativa del sistema.
- **PA-4B.18 — Traducción física ADR 0020.** Separación final entre catálogos/base de plataforma, configuración/copias del tenant y respuestas clínicas tenant-local, con unicidad, FK y RLS coherentes. Bloquea la primera migración de plantillas.

### Anexo C — código interno de afecciones

- **PA-4C.1 — Ortografía de la lámina.** Confirmar si se mantiene la grafía de referencia o se corrige.
- **PA-4C.2 — Equivalencia CIE-10.** Si cada código interno tendrá equivalencia sugerida o convive sin mapeo.
- **PA-4C.4 — Validación de símbolos.** Validación de los trazos de los 30 símbolos contra la lámina original por la profesional de referencia.
- **PA-4C.5 — Vinculación con plantillas.** Si los campos `zona_corporal` podrán invocar el catálogo interno como propone el anexo.
- **PA-4C.6 — Restricciones por dedo.** Si ciertos códigos aplican solo a dedos específicos y si la API valida o advierte.
- **PA-4C.7 — Códigos nuevos.** Quién define/valida códigos mayores a 30 y con qué proceso.
- **PA-4C.8 — Acceso de no habilitados.** Si un profesional no habilitado conserva lectura del catálogo/marcas históricas o pierde todo acceso.
- **PA-4C.9 — Catálogo con inactivos.** Si hace falta exponer `incluirInactivos=true` a profesionales.
- **PA-4C.10 — Habilitación por tenant.** Cómo representar que el catálogo interno está habilitado solo para ciertos tenants sin contradecir ADR 0020 ni exponerlo a instituciones ajenas. Bloquea el modelo físico.
- **PA-4C.11 — Leyenda en exportación.** Si la exportación/impresión interna incluye leyenda de códigos usados, página completa o ninguna; nunca habilita visibilidad del código para el rol `paciente`.

<a id="economía"></a>

## Etapa 5 — Gestión económica

- **Alcance económico.** Qué cuotas, fondos, ingresos y gastos se controlan, con qué conceptos, moneda y permisos. No se documentan importes.
- **Formato del período de cuota.** Mensual, anual u otro formato exacto.
- **Visibilidad del profesional.** Si el profesional puede ver el estado de su propia cuota.
- **PA-5.1 — Corrección de movimientos.** Contra-asiento con referencia o edición. La propuesta compatible con permisos actuales es contra-asiento.
- **PA-5.2 — Conceptos.** Catálogo controlado de conceptos de ingreso/gasto o texto libre.
- **PA-5.3 — Cuota e ingreso.** Si registrar el pago de una cuota genera automáticamente un movimiento de ingreso.
- **PA-5.4 — Fechas futuras.** Si se permiten movimientos con fecha futura.

## Etapa 6 — Comisión por uso del sistema

Las PA-6.1 a PA-6.8 están resueltas como diseño conceptual, pero la etapa sigue planificada y no autorizada. Las preguntas operativas abiertas son:

- **PA-6.9 — Administración de `administrador_plataforma`.** Quién asigna/revoca ese rol y por qué vía operativa.
- **PA-6.10 — Lectura de auditoría de plataforma.** Si presidencia puede leer eventos de su tenant registrados en `auditoria_plataforma` o solo auditoría tenant-local.
- **PA-6.11 — Falta de corrida de conteo.** Qué hacer operativamente cuando no hubo corrida entre los días 1 y 7.
- **PA-6.12 — Alta antes de la corrida.** Confirmar el caso límite de aprobación entre el día 1 y el día 7; la invariante técnica es no cobrar dos veces el mismo usuario/período.
- **PA-6.13 — Personas sin cuenta.** Circuito para solicitar alta de alguien que todavía no tiene usuario vinculado a la institución.
- **PA-6.14 — Reglas financieras finas.** Moneda, redondeo, vencimientos, días de corte 29 a 31 y relación con facturación fiscal/legal fuera del sistema. Sin documentar importes ni condiciones.
- **PA-6.15 — Cobro con Mercado Pago.** Circuito exacto, quién inicia el pago y si existe acción de pago desde el frontend.
- **PA-6.16 — Renovación de contrato.** Si una solicitud de alta aprobada se conserva al renovar o cada contrato exige incorporación explícita.

## Etapa 7 — Dictado por voz con IA propia

- **PA-7.1 — Servicio de IA.** Qué servicio(s) se soportan, modalidad de credenciales del profesional y sincronía de transcripción. La suscripción/costo no se documentan aquí.
- **PA-7.2 — Consentimiento del paciente.** Si hace falta consentimiento específico para dictado/transcripción con IA, su texto, canal y momento.

## Etapa 8 — Simulador 3D ampliado

- **PA-8.1 — Fuentes y validación clínica.** Fuentes clínicas, proceso de curación y validación de correlaciones entre afecciones del pie y el resto del cuerpo.

## Etapa 9 — Especialidades en los perfiles

- **PA-9.1 — Catálogo de especialidades.** Lista completa enviada por presidencia y reglas de equivalencia/validación contra formación. Los ejemplos ya mencionados no constituyen catálogo cerrado.

## Etapa 10 — Correos institucionales

- **PA-10.1 — Proveedor definitivo.** Elegir el proveedor de casillas institucionales entre los candidatos evaluados y cerrar capacidades técnicas requeridas. La comparación comercial queda fuera del repositorio.
- **Aprobación de la etapa.** Además del proveedor, la etapa completa requiere aprobación expresa antes de implementar o provisionar cualquier casilla real.

## Resueltas, cerradas o verificadas

Se conservan para trazabilidad. No reabrir salvo decisión nueva.

| Entrada                                          | Estado al 2026-12-26                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alcance de la primera entrega y plazo inicial    | Superados por la implementación y la producción real.                                                                                                                                                                                                                                                                                                                                                                |
| **PA-0.10** Llamadas públicas                    | Resuelta: verificación/disponibilidad/reserva desde navegador; padrón, contenidos y profesionales desde servidor con caché.                                                                                                                                                                                                                                                                                          |
| **PA-0.12** Schema por institución               | Resuelta por ADR 0020 e implementada.                                                                                                                                                                                                                                                                                                                                                                                |
| **PA-0.14** Dominio propio                       | Resuelta operativamente: el dominio institucional está activo en producción. Custodia/renovación quedan como runbook operativo, no como pregunta de producto.                                                                                                                                                                                                                                                        |
| **PA-0.15** Almacenamiento en la nube            | Resuelta como tecnología y configuración productiva: Cloudflare R2 privado detrás del driver interno. Backup, evidencia de smoke, inventario y evaluación legal/regional quedan en endurecimiento de PA-0.3/PA-0.4.                                                                                                                                                                                                  |
| Rol `comision`                                   | Eliminado el 2026-12-09. Roles conceptuales finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.                                                                                                                                                                                                                                       |
| Multiplicidad de roles                           | La implementación permite varias membresías/roles por persona; cualquier restricción nueva sería una decisión funcional nueva.                                                                                                                                                                                                                                                                                       |
| **PA-1.12** Impresión de credenciales            | Cerrada como capacidad técnica: impresión individual y en lote implementada en frontend. La logística de tandas reales es operativa.                                                                                                                                                                                                                                                                                 |
| **PA-2.1 a PA-2.9**                              | Resueltas en la especificación de Oleada 1: **PA-2.1** duración por franja, **PA-2.2** recordatorios 24 h/2 h, **PA-2.3** tope de 2 sin CAPTCHA, **PA-2.4** SSE propio, **PA-2.5** autogestión OTP/enlaces, **PA-2.6** Meta Cloud API como proveedor diseñado, **PA-2.7** Calendar opcional por profesional, **PA-2.8** lectura institucional sin escritura y **PA-2.9** ventana de 15 días.                         |
| **PA-2.12** Validación manual de pacientes       | Resuelta el 2026-12-26: cada profesional valida manualmente a sus propios pacientes cuando el paciente ya sacó turno usando WhatsApp. El OTP verifica el canal/contacto, pero no reemplaza esa validación organizativa. La implementación de permisos, rutas y pantallas queda pendiente.                                                                                                                            |
| Adopción frente a Geblix                         | Resuelta el 2026-12-26 en lo conceptual: no se convive con Geblix; se migra completamente a este sistema. Fecha de corte, export y verificación de datos históricos quedan como detalles operativos abiertos.                                                                                                                                                                                                        |
| Estado `nuevo`/`reservado`                       | Resuelta el 2026-12-26: `nuevo` se elimina del modelo objetivo y `reservado` pasa a ser el estado inicial canónico. El ciclo objetivo es `reservado → confirmado → realizado`, más `vencido`, `modificado` y `cancelado`; la migración del código/datos sigue pendiente.                                                                                                                                             |
| Inscripciones en etapa 3                         | Resuelta en diseño: la etapa incluye convocatorias e inscripciones; implementación pendiente.                                                                                                                                                                                                                                                                                                                        |
| **PA-3.13** Número de ley                        | Resuelta para el dato bloqueante: Ley 5784/18 confirmada por listado oficial citado en la orden de implementación. El texto editorial final sigue siendo validación de contenido.                                                                                                                                                                                                                                    |
| **PA-3.14** Localidad del matriculado            | Resuelta el 2026-12-26: la localidad debe mostrarse en el padrón público y en el perfil público. La implementación actual backend/frontend todavía la omite y debe actualizarse en la PR correspondiente.                                                                                                                                                                                                            |
| **PA-4C.3** Código interno visible para paciente | Cerrada el 2026-12-09: paciente y público nunca ven el código interno.                                                                                                                                                                                                                                                                                                                                               |
| **PA-6.1 a PA-6.8**                              | Resueltas como diseño conceptual de la etapa 6: **PA-6.1** uso por asociado activo, **PA-6.2** reporte solo de plataforma, **PA-6.3** validación de usuarios, **PA-6.4** contrato/facturación mensual, **PA-6.5** Mercado Pago como medio previsto, **PA-6.6** roles de plataforma en base, **PA-6.7** visibilidad institucional de contratos/facturas y **PA-6.8** auditoría separada. No autorizan implementación. |
| **PA-10.2 a PA-10.8**                            | Resueltas en la spec de etapa 10: **PA-10.2** dirección normalizada, **PA-10.3** alcance de casillas personales/de rol, **PA-10.4** ciclo de baja/retención, **PA-10.5** modo de contraseñas, **PA-10.6** DNS/verificación, **PA-10.7** separación transaccional y **PA-10.8** uso público de la casilla institucional. No autorizan implementación.                                                                 |

Cuando una pregunta abierta se cierre, se anota la fecha y la referencia en el cerebro y se actualiza la spec correspondiente. No se borra la trazabilidad.
