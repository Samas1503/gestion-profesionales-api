# Preguntas abiertas

Salen de la reunión, de la propuesta y de la operación real. Si una sesión necesita una respuesta para avanzar, se anota acá en vez de elegirla en el código. Las entradas tachadas o marcadas como resueltas se conservan solo como trazabilidad; las demás siguen abiertas o parcialmente abiertas al 2026-12-23.

## Entrega y proyecto

- ~~Alcance de la primera entrega.~~ Superada por la implementación real: ya se implementaron en backend la fundación, legajos/credencial, portal y agenda. Las etapas 4 y 5 siguen fuera hasta orden explícita.
- ~~Plazo inicial mencionado para enero.~~ Entrada histórica: ya existe una producción inicial con legajos reales. Cualquier fecha nueva de cierre operativo se acuerda fuera del repo.
- Titularidad del sistema y de este repositorio. La licencia quedó `UNLICENSED` hasta que eso se defina.
- El dominio institucional del frontend ya existe y responde; el backend sigue siendo multi-institución en su URL `vercel.app` por decisión operativa. Queda cerrar/verificar la custodia del dominio, CORS finales por entorno y la configuración productiva de las URLs de verificación (PA-0.14/PA-0.2).
- Quién, del lado del Colegio, valida cada etapa.
- Cantidad de matriculados. La propuesta habla de cerca de 30. El número final lo confirma el Colegio.
- Quién crea tenants en la plataforma. Hoy es una operación con el rol de migración. No hay rol de administrador de plataforma.

## Plataforma e infraestructura

- **PA-0.1** Reencuadrada: la autenticación productiva actual es propia por [ADR 0028](adr/0028-autenticacion-propia-con-identificador-y-contrasena.md). La pregunta abierta ya no es Neon Auth vs Supabase, sino si se mantiene ese camino, se agrega Google como federación complementaria de ADR 0023 o se retoma un proveedor externo/JWKS. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.2** Alojamiento y operación serverless. Parcialmente resuelta: la API está en Vercel Functions con runtime Node, Neon por TCP/`pg`, workers por intervalos internos o `POST /v1/interno/worker-tick` disparado por cron externo. Siguen abiertos store compartido de rate limit si escala, observabilidad de workers, ajuste fino del pool/timeouts y topología final de dominio/proxy. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.3** Región de Neon y transferencia internacional de datos personales (Ley 25.326 art. 12): base de legitimación. El responsable eligió São Paulo (`gru1`) para el recurso inicial por latencia, pero eso no cierra la base legal ni la evaluación de transferencia. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.4** Retención de la ventana de restauración de Neon y del respaldo lógico de largo plazo; quién custodia el respaldo cifrado. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.5** Quién lee el log de auditoría, por qué vía y cuánto tiempo se conserva. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.6** Automatizar branch de Neon por PR. Requiere secreto de API de Neon en GitHub. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.7** Adoptar `fast-check` para tests de propiedades. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.9** Valores definitivos de rate limit y p95. Los valores de las specs son propuestas iniciales. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-0.10** ~~Si las rutas públicas se llaman directo desde el navegador.~~ Resuelta el 2026-12-08 y ajustada por el responsable el mismo día: verificación, disponibilidad y reserva se llaman directo desde el navegador, con CORS por lista de orígenes y límite por IP con `TRUST_PROXY=1` en Vercel. Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next, con caché de hasta 60 s (padrón) y 300 s (contenidos y profesionales). Equivale a P-42 del frontend. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md), RN-0.37.
- **PA-0.11** Límite por IP de las rutas públicas que llama el servidor de Next (padrón, contenidos, profesionales con agenda): todas comparten la IP de salida del frontend y el throttler `publico` (60 req/min) las cuenta como un solo cliente. Hoy se mitiga con la caché del frontend y el `limite` máximo de 100. Si la búsqueda del padrón lo agota, hace falta otro throttler o un mecanismo de confianza entre servidores. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md), RN-0.37.
- **PA-0.12** ~~Schema por institución.~~ Resuelta el 2026-12-10: se adopta separación **lógica** por schema tenant antes de producción/datos reales; catálogos y asignaciones de roles quedan en `public` como control plane; cada usuario de aplicación queda limitado efectivamente a las instituciones donde tenga membresía validada, sin logins de Postgres por usuario final; las instituciones esperadas son chicas; exportaciones, baja, retención y backups pueden tener políticas propias por institución mediante exportaciones lógicas por schema. Ver [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md) y [análisis de schema por institución](analisis-y-diseno/08-schema-por-institucion.md). La custodia/retención exacta de respaldos sigue en PA-0.4.
- **PA-0.13** Project-per-institution en Neon antes de producción. El 2026-12-10 se decidió mantener schema-per-institution para la demo/fase 1 y revisar esta alternativa antes de cargar datos reales si las instituciones necesitan restauración/PITR independiente, residencia regional, cómputo aislado o custodia contractual de backups por institución. No es necesaria solo para evitar conflictos de nombres: los schemas vigentes usan `tenant_<slug_seguro>_<uuid12>` por [ADR 0021](adr/0021-nombres-legibles-de-schemas-tenant.md). Si se adopta, el proyecto actual pasaría a ser catálogo/control plane y cada institución tendría proyecto propio; hay que diseñar ruteo de conexiones, migraciones federadas y reconciliación/outbox para escrituras catálogo+tenant.
- **PA-1.5** Alta de cuentas y membresías: hoy es operación manual con el rol dueño; si hace falta un circuito de administración de usuarios. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-0.14** Dominio propio del Colegio. **Operativamente resuelta:** el dominio del frontend existe y está verificado; el backend no se ata al dominio de una institución. Sigue abierta solo la documentación/custodia operativa (titularidad, renovación, acceso de recuperación y runbook sin secretos) y la verificación final de las URLs de verificación por entorno. Ver [anexo de lanzamiento](specs/etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md).
- **PA-0.15** Almacenamiento en la nube. **Tecnología elegida e implementada:** Cloudflare R2 detrás del driver interno ([ADR 0029](adr/0029-almacenamiento-privado-en-cloudflare-r2.md)). Sigue abierta la parte operativa/legal: validez real de cuenta/bucket/credenciales, región/residencia y evaluación de transferencia, smoke real de subida/descarga, backups/retención y migración de objetos si existieran. La configuración productiva cargada es suficiente para que la API arranque, pero no reemplaza esa verificación operativa. Ver [anexo de lanzamiento](specs/etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md).
- **PA-0.16** Reencuadrada por ADR 0028: los matriculados ya tienen una vía sin Google mediante username/DNI/correo + contraseña propia. La pregunta que queda es si Google se implementa como federación complementaria de ADR 0023 o se descarta/pospone. Ver [anexo de usuarios](specs/etapa-0-anexo-usuarios-roles-permisos.md).

## Sitio y portal

- Si el sitio sigue en Google Sites o si el portal público es el de este sistema.
- ~~Si la etapa 3 incluye inscripción a cursos o solo difusión.~~ **Resuelta el 2026-12-10:** incluye inscripción. Cada curso tiene convocatoria con destinatarios (matriculados y, según el curso, no matriculados y estudiantes de podología), las inscripciones se registran y el cobro emite comprobante interno del Colegio integrado con finanzas. Los cursos pueden ser dictados por profesionales externos. Ver [anexo de la etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.1** Orden de autoridades y campos estructurados (cargo, período). Hoy hay `titulo` y `cuerpo`. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.2** Enlace a la fuente de cada norma de legislación. El frontend lo pide y no hay columna. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.3** Campo “título” en el padrón. El frontend lo pide y no hay dato en el legajo. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.4** Imágenes/adjuntos en contenidos. Las portadas de cursos/eventos ya están implementadas con archivos autorizados. Queda abierta la necesidad de adjuntos genéricos o varias imágenes por contenido. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.5** Autoinscripción pública sin cuenta (formulario web con datos de contacto) o solo carga manual por secretaría/presidencia más autoinscripción de matriculados con cuenta. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.6** Datos mínimos del inscripto no matriculado o estudiante, cómo se evita duplicar personas externas y cómo se acredita la condición de estudiante de la carrera de podología. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.7** Datos del disertante externo además del nombre de exhibición: título profesional, especialidad, presentación pública y contacto interno. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.8** Si hay lista de espera cuando el cupo se completa y si las vacantes restantes se publican. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.9** Si el costo de la inscripción se diferencia por tipo de destinatario (matriculado, no matriculado, estudiante). Hoy hay un solo costo por convocatoria. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.10** Si el inscripto puede cancelar su inscripción por sí mismo y cómo se reintegra un cobro ya registrado al cancelar. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.11** Numeración y formato del comprobante interno del Colegio por cobro de inscripciones. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.12** Si los eventos también tienen convocatoria e inscripción o solo los cursos/capacitaciones. Ver [anexo etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).
- **PA-3.13** Número de ley de creación del Colegio y fecha de creación, para el aviso de información pública en el portal. Dato institucional pendiente. Reunión del 2026-12-13. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.14** Si se muestra la localidad de cada matriculado en la provincia. Reunión del 2026-12-13. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).
- **PA-3.15** Qué roles, además de presidencia, ven las quejas y sugerencias (lo define la comisión directiva). Reunión del 2026-12-13. Ver [anexo de quejas y sugerencias](specs/etapa-3-anexo-quejas-y-sugerencias.md).
- **PA-3.16** Quién puede enviar quejas y sugerencias y si se admite anonimato en la visualización. Implementación actual: solo profesional autenticado y el sistema siempre registra autoría; paciente/público quedan denegados. La ampliación de emisores y la visualización del autor siguen abiertas. Ver [anexo de quejas y sugerencias](specs/etapa-3-anexo-quejas-y-sugerencias.md).
- **PA-3.17** Documentos exactos y circuito completo de la solicitud de matriculación de recién egresados. Ver [spec etapa 3](specs/etapa-3-portal-publico.md).

## Roles

- ~~Qué información ve la comisión directiva.~~ **Cerrada el 2026-12-09:** se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.
- Qué información adicional verá el matriculado. Ya implementado: su legajo, datos personales propios, documentación/faltantes, credencial, formación validada y agenda propia. La pregunta restante es si se amplía ese alcance.
- Si presidencia y secretaría deben separarse más en la práctica. Hoy comparten gran parte de la operación, pero no todo: secretaría valida registros y presidencia asigna roles; las celdas exactas están en la matriz generada.
- Si tesorería emitirá credenciales o publicará contenidos: sigue `a_definir` y por tanto denegado. En agenda no tiene acceso según PA-2.8.
- ~~Si una misma persona puede tener más de un rol en el tenant.~~ La implementación lo permite mediante varias filas de `membresias`; cualquier restricción nueva sería decisión funcional.
- ~~Si secretaría opera turnos en nombre de un paciente.~~ Resuelta con PA-2.8: secretaría solo lee agendas. El paciente gestiona por portal OTP/enlaces, sin cuenta persistente implementada.
- Si alguien además del profesional tiene acceso de auditoría a la historia clínica. Hoy la RLS dice que no.
- **PA-2.8** ~~Quién además del profesional ve y opera la agenda.~~ **Resuelta el 2026-12-11:** presidencia y secretaría pueden **ver** los turnos de cualquier profesional del tenant, sin poder hacer cambios; tesorería no accede. Solo el profesional opera su propia agenda. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).

## Legajos

- Campos definitivos del legajo más allá del modelo implementado. Se cargó una primera versión productiva, pero el padrón oficial completo y el esquema de `datos` siguen pendientes (ver PA-1.8).
- Lista definitiva de documentos del prontuario y cuáles son obligatorios: pendiente institucional (PA-1.13). Existe una lista ficticia/semilla y no debe tratarse como definitiva.
- Formato visual final de la credencial impresa. El backend expone los datos mínimos y la URL/token de verificación; la presentación visual es frontend/operación y el generador offline histórico no forma parte del contrato.
- **PA-1.1** Qué tipos de documento son anuales (periodicidad por tipo) para calcular faltantes por año. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.2** Parcialmente cerrada en implementación: el profesional ve `LegajoPropio`, presenta documentación propia y edita exactamente `fechaNacimiento`, `email`, `telefono` y `domicilio`. Sigue abierta solo si se desea ampliar otros campos editables o visibles. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.3** Campos definitivos de la verificación pública. Implementación actual: nombre completo, matrícula, habilitación y nombre del Colegio; falta confirmación institucional final. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.6** Si un profesional `no_habilitado` conserva la credencial activa (verificación responde `habilitado=false`) o se revoca al cambiar el estado. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.7** Foto del profesional en la credencial impresa: si se usa y cómo se carga/vincula/reemplaza. El campo `fotoUrl` existe y el almacenamiento admite contextos de foto, pero no hay circuito completo de archivo/avatar asociado al legajo ni invalidación/regeneración de credencial por cambio de foto. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.8** Campos definitivos del legajo, pendientes del padrón oficial de asociados que entrega el Colegio. Mientras tanto hay un modelo provisorio, fácil de ajustar: datos personales en tabla aparte, formación en una tabla con `tipo`, y el mapeo de columnas del importador en un archivo editable. Ver [plan de la fase 1, §7 bis](plan-fase-1.md). El esquema de `datos` también lo define el Colegio.
- **PA-1.9** Si el perfil público muestra también a los profesionales `no_habilitado` o `pendiente`. Hoy solo se publican los `habilitado`; los demás responden 404.
- **PA-1.10** Si el lugar de atención se publica en el perfil público. Hoy no se publica, porque puede ser un domicilio particular.
- **PA-1.11** Qué otros roles, además de presidencia, secretaría y el propio profesional, pueden ver los datos personales internos (DNI, fecha de nacimiento, contacto). Hoy ninguno: tesorería no los ve.
- **PA-1.12** Si las credenciales se pueden imprimir antes de fin de año. Reunión del 2026-12-13. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.13** Lista exacta de los 15 documentos requeridos del legajo y cuáles son obligatorios (la confirma el Colegio). Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.14** Contenido exacto de la credencial. Dato institucional pendiente. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-1.15** Si tesorería ve el panel de inicio y la exportación CSV de legajos. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).

## Turnos

- ~~Recordatorios.~~ Resuelta con PA-2.2: 24 h y 2 h antes, ambos con Confirmo/Reprogramar.
- ~~Google Calendar. El criterio dice que los turnos se reflejan en el calendario configurado. En la reunión se habló de una conexión opcional.~~ Resuelta con PA-2.7 el 2026-12-09: conexión opcional por profesional, con su propia cuenta y evento mínimo.
- ~~Diferencia entre Nuevo y Reservado.~~ Superada por la máquina de estados implementada; cualquier renaming de UX es del frontend.
- ~~Si hay prestaciones con duración distinta.~~ La implementación base usa duración por franja. La iteración de tipos de turno configurable queda abierta en PA-2.11 y especificada sin implementar.
- Guion/textos finales del chatbot y plantillas de WhatsApp. La implementación existe con proveedor simulado/Meta, pero falta aprobación operativa de textos y verificación de Meta.
- **PA-2.11** Lista completa de tipos de turno y sus duraciones (la define el Colegio con los profesionales). Reunión del 2026-12-13. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md) y [ADR 0026](adr/0026-tipos-de-turno-configurables-por-profesional.md).
- **PA-2.12** Quién valida a los usuarios pacientes (el sistema automáticamente, el profesional, secretaría u otro). Reunión del 2026-12-13. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- ~~Cuántos reintentos y con qué demora.~~ Resuelta: 3 reintentos con esperas de 5 min, 30 min y 2 h.
- ~~Si Reprogramar ofrece horarios en el chat o vuelve a la pantalla de reserva.~~ Implementado por el flujo guiado y enlaces/portal; validar UX final con el Colegio.
- Si la agenda de la etapa 2 reemplaza el consultorio que hoy usa Geblix, la de todos los matriculados, o ambas. El sistema implementado soporta agendas por profesional del tenant; la adopción organizativa y migración desde Geblix siguen abiertas.
- En qué momento se piden teléfono y foto del paciente. La reserva implementada usa teléfono para WhatsApp/OTP; no hay foto de paciente implementada.
- **PA-2.1** ~~Duración del turno por profesional/franja y relación con un catálogo de prestaciones.~~ **Resuelta el 2026-12-11:** la duración la define cada franja horaria del profesional (`horarios.duracion_turno_minutos`). No hay catálogo de prestaciones. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.2** ~~Hora de envío del recordatorio del día anterior.~~ **Resuelta el 2026-12-11:** ya no hay un único recordatorio de víspera. Se envían dos recordatorios por turno, a las 24 h y a las 2 h antes del inicio, ambos con botones Confirmo/Reprogramar. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.3** ~~Tope de turnos futuros activos por documento y CAPTCHA.~~ **Resuelta el 2026-12-11:** tope de 2 turnos futuros activos por documento y tenant; sin CAPTCHA en la reserva pública. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.4** ~~Canal de tiempo real para la disponibilidad.~~ **Resuelta el 2026-12-11:** se implementa SSE propio del backend con eventos de invalidación de disponibilidad. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.5** ~~Si el paciente puede cancelar o reprogramar desde la web y cómo se identifica sin cuenta.~~ **Resuelta el 2026-12-11:** sí, con las dos vías: botones Confirmo/Reprogramar en los recordatorios (enlaces firmados de un solo uso que abren la gestión web) y portal del paciente con ingreso por DNI + código de un solo uso enviado por WhatsApp, que muestra todos sus turnos. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.6** ~~Plantillas de WhatsApp aprobadas por el proveedor.~~ **Resuelta el 2026-12-11:** el proveedor es Meta Cloud API directo. Los textos se redactan en la spec como parte de la implementación y el responsable los aprueba antes de enviarlos a Meta; la aprobación de Meta es trámite operativo previo a producción, no bloquea el desarrollo con proveedor simulado. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.7** ~~Google Calendar: cuenta por profesional o una del Colegio; qué datos lleva el evento.~~ **Resuelta el 2026-12-09:** conexión opcional por profesional con su propia cuenta de Google, mediante OAuth; no se usa una cuenta del Colegio. El evento lleva solo “Turno”, inicio, fin y zona horaria, sin DNI, nombre, teléfono, motivo ni asistentes. Los refresh tokens se cifran con envelope encryption y los access tokens no se persisten; DNI y matrícula no se usan como material criptográfico. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md), [anexo Google Calendar](specs/etapa-2-anexo-google-calendar.md) y [ADR 0019](adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md).
- **PA-2.9** ~~Antelación mínima y máxima para reservar.~~ **Resuelta el 2026-12-11:** ventana máxima de 15 días hacia adelante, sin antelación mínima (se puede reservar para el mismo día si hay hueco). Además el profesional puede marcar su disponibilidad por períodos y ningún cambio de disponibilidad cancela ni mueve turnos ya agendados. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).
- **PA-2.10** Proveedor de KMS/secret manager para la KEK y custodia de secretos OAuth en producción. **Cerrada como decisión de momento el 2026-12-11:** se elige antes de salir a producción; queda como requisito de salida. Mientras tanto el cifrado con clave por variable de entorno solo vale para desarrollo/tests y Google Calendar no se habilita en producción. Ver [anexo Google Calendar](specs/etapa-2-anexo-google-calendar.md).

## Historia clínica

- Catálogo de zonas de la ficha gráfica.
- Si la historia es de un profesional o se comparte entre profesionales del tenant. El schema y la RLS usan la primera lectura.
- Novedad de Geblix sobre historias clínicas mencionada para enero. Hay que investigarla antes de migrar.
- **PA-4.3** Si un profesional `no_habilitado` puede seguir leyendo y escribiendo historias. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
- **PA-4.4** Foto del paciente: depende del almacén y del momento de carga. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
- **PA-4.5** Unicidad de la historia (Ley 26.529 art. 17): si cada consultorio es un establecimiento distinto y sostiene la historia por profesional. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
- **PA-4A.1** Qué codificación usa hoy la podóloga (CIE-10, nomenclador propio u otra) y si el Colegio quiere interoperar más adelante con SNOMED CT o CIE-11. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.2** Si necesita manos u otras zonas además del pie y las uñas, y con qué nivel de detalle. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.3** Validar la lista de códigos CIE-10 del catálogo inicial: cuáles sobran y cuáles faltan. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.4** Escala de severidad: propia o una escala clínica reconocida. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.5** Si una zona inusual para un código debe bloquear o solo advertir. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.6** Qué datos de las afecciones salen en un informe al paciente. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.7** Si las afecciones se registran en la consulta con tablet (tiempo real) o después. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.8** Política de auditoría de lecturas del mapa. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.9** Captura o descripción del ejemplo de referencia de la podóloga (el enlace de Pinterest no se pudo abrir). Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.10** Ilustración realista o esquemática, y si hace falta vista lateral del pie. _Parcialmente resuelta el 2026-12-08:_ el usuario aprobó el prototipo 3D. Ver [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4A.11** Validación de la anatomía del modelo 3D (pie y mano) por la podóloga.
- **PA-4A.12** Si hace falta una zona propia para el tobillo (`PIE-TOBILLO`) o si alcanza con `PIE-RETROPIE-DORSAL` («Retropié y tobillo»).
- **PA-4.11** Cómo se registra la clasificación de diabetes del paciente (campo fijo del núcleo, pregunta de plantilla o ambos). Reunión del 2026-12-13. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
- **PA-4.12** Descripciones de afecciones aportadas por los podólogos matriculados expertos (reunión a planificar). Ver [spec etapa 4](specs/etapa-4-historia-clinica.md) y [anexo de etapa 4](specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).
- **PA-4.13** Reconciliar el `GET /v1/pacientes` proyectado para historia clínica (búsqueda exacta por `documentoTipo` + `documentoNumero`, 0 o 1 resultado) con el listado de agenda implementado el 2026-12-23 (`q`, `limite` y cursor). Antes de implementar etapa 4 hay que decidir si conviven en esa ruta mediante filtros o si alguna operación cambia de ruta; no resolverlo silenciosamente en código.

## Economía

- Qué cuotas, fondos y gastos se controlan, y de qué manera.
- Formato del período de la cuota.
- Si un movimiento se corrige con otro asiento o se edita. `app_user` hoy no puede editar ni borrar movimientos.
- Si el profesional ve el estado de su propia cuota.
- **PA-5.1** Corrección de movimientos: contra-asiento con referencia o edición. La propuesta compatible con permisos actuales es contra-asiento. Ver [spec etapa 5](specs/etapa-5-gestion-economica.md).
- **PA-5.2** Catálogo de conceptos de ingreso/gasto o texto libre. Ver [spec etapa 5](specs/etapa-5-gestion-economica.md).
- **PA-5.3** Si el pago de una cuota genera automáticamente un movimiento de ingreso. Ver [spec etapa 5](specs/etapa-5-gestion-economica.md).
- **PA-5.4** Si se permiten movimientos con fecha futura. Ver [spec etapa 5](specs/etapa-5-gestion-economica.md).

## Comisión por uso (etapa 6, planificada)

- **PA-6.1** ~~Qué se entiende por uso del sistema y con qué se mediría, sin definir importes ni porcentajes en este repositorio.~~ **Resuelta el 2026-12-08:** «uso» es el cobro de una cuota por asociado para poder usar el sistema (suscripción de plataforma por asociado activo), replicada a los asociados de otras instituciones que usen el sistema (cada tenant). Ver [spec etapa 6](specs/etapa-6-comision-por-uso.md).
- **PA-6.2** ~~Si hará falta algún cálculo o reporte del uso y quién lo consultaría.~~ **Resuelta el 2026-12-08:** el reporte lo consulta solo el responsable, como administrador de la plataforma (`administrador_plataforma`, rol propuesto fuera de la RLS por tenant). Nunca los usuarios de un tenant (presidencia, tesorería, secretaría, profesionales).
- **PA-6.3** ~~Qué cuenta como asociado «activo» para el conteo: ¿habilitado, con cuenta, con acceso en el período u otro criterio? Se relaciona con el estado de habilitación de la etapa 1.~~ **Resuelta el 2026-12-08:** un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece. **Ampliada el 2026-12-08:** la validación del registro la hace un administrador de la institución (`administrador_institucion`, rol planificado) o un secretario/encargado (`secretaria`, rol existente). Solo los usuarios validados así cuentan como activos, sean o no profesionales matriculados. El registro de validación (`validaciones_registro_usuario`: quién, con qué rol, cuándo) queda separado de la habilitación de la etapa 1.
- **PA-6.4** ~~Período de facturación de la comisión por uso (mensual, anual u otro) y qué pasa con altas y bajas dentro de un período.~~ **Resuelta el 2026-12-08:** mediante un contrato semestral o anual entre el responsable y cada institución, que deja muy claro y de manera detallada el monto mensual por cada asociado. La facturación es mensual bajo ese contrato, con una línea por asociado activo del mes. **Ampliada el 2026-12-08:** el conteo se hace siempre dentro de la primera semana de cada mes (corrida entre el día 1 y el día 7, zona horaria del tenant), con el estado en el momento de la corrida. Las altas posteriores a la corrida entran en el mes siguiente; las bajas posteriores siguen en la factura del mes en curso.
- **PA-6.5** ~~Medio de cobro de la comisión por uso. No se documentan importes ni condiciones en este repositorio.~~ **Resuelta el 2026-12-08:** Mercado Pago, con destino a la cuenta del responsable. La integración (abstracción de proveedor, webhook idempotente, estados de pago, credenciales solo en variables de entorno) se configura más adelante y queda solo planificada.
- **PA-6.6** ~~Cómo se identifica al administrador de la plataforma: tabla propia, claim de servidor o lista de usuarios. Hoy no hay rol de administrador de plataforma.~~ **Resuelta el 2026-12-08:** con roles en la base de datos. Tabla de roles de plataforma `roles_plataforma` (planificada), sin `tenant_id`, fuera de `membresias`; se consulta con `app.es_administrador_plataforma()` (SECURITY DEFINER). Las tablas de plataforma usan RLS forzada con políticas para ese rol, sin `BYPASSRLS`.
- **PA-6.7** ~~Si el tenant ve algún aviso o factura de la comisión, o si solo la ve el administrador de la plataforma. Por defecto, solo el administrador de la plataforma.~~ **Resuelta el 2026-12-08:** la institución ve los contratos y las facturas mensuales que va a pagar, con el detalle de cada asociado por el que paga. Se propone que dentro del tenant las vea `tesoreria`, en solo lectura y bajo la RLS del tenant. Solo `administrador_plataforma` crea y edita contratos y facturas y ve el reporte entre instituciones. **Ampliada el 2026-12-08:** además de `tesoreria`, `presidencia` y `secretaria` también ven los contratos y las facturas de su institución, en solo lectura. Toda consulta queda auditada. **Ampliada otra vez el 2026-12-08:** `administrador_institucion` (planificado) también los ve, en solo lectura y auditado igual que los demás roles.
- **PA-6.8** ~~Auditoría de accesos al reporte de plataforma: si `auditoria` (exige `tenant_id NOT NULL`) admite eventos de plataforma o si hace falta un registro aparte.~~ **Resuelta el 2026-12-08:** las acciones del administrador de la plataforma se auditan igual que las de todos los roles. Tabla aparte `auditoria_plataforma` (planificada), con la misma estructura que `auditoria`, `tenant_id` opcional y `alcance` (`plataforma` o `tenant`). `auditoria` no cambia. Las lecturas de contratos y facturas por roles del tenant se registran en la `auditoria` de su tenant.

## Etapas futuras (7, 8 y 9, planificadas)

- **PA-7.1** Qué servicio de IA se usará para el dictado por voz de la historia clínica (cada profesional conecta y paga su propia suscripción). Ver [spec etapa 7](specs/etapa-7-dictado-por-voz-con-ia-propia.md).
- **PA-7.2** Si hace falta un consentimiento específico del paciente para el dictado y la transcripción con IA. Ver [spec etapa 7](specs/etapa-7-dictado-por-voz-con-ia-propia.md).
- **PA-8.1** Fuentes clínicas y validación de las correlaciones entre afecciones del pie y el resto del cuerpo. Ver [spec etapa 8](specs/etapa-8-simulador-3d-ampliado.md).
- **PA-9.1** Lista completa de especialidades (la envía la presidencia): pie diabético, heridas, ortopodología, biomecánica y otras. Ver [spec etapa 9](specs/etapa-9-especialidades-en-perfiles.md).

## Migración

- Cómo se exporta Geblix (turnos, pacientes, historias). No hay mapeo ni importador implementado; la agenda actual no se migró desde Geblix.
- Encabezados/formato definitivo de las planillas completas del legajo. La primera carga productiva usó el padrón/comisión conocidos, pero los campos definitivos del legajo y sus fuentes siguen pendientes (PA-1.8).

## Legal y datos personales

- **PA-0.8** Inscripción de la base ante la AAIP y circuito de derechos de acceso, rectificación y supresión: quién responde y en qué plazo. Ver [spec etapa 0](specs/etapa-0-fundacion-arquitectura.md).
- **PA-1.4** Texto de aviso y base de legitimación para publicar nombre y matrícula en padrón y verificación. Ver [spec etapa 1](specs/etapa-1-legajos-y-credencial.md).
- **PA-4.1** Cómo se atiende el pedido de copia de la historia por el paciente (Ley 26.529 art. 14, 48 h): exportación desde la API o circuito manual. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
- **PA-4.2** Cifrado a nivel de columna de las notas clínicas y custodia de la clave. Ver [spec etapa 4](specs/etapa-4-historia-clinica.md).
