# Modelo de datos

> **Estado de sincronización (2026-12-10):** documento parcialmente histórico. Describe el modelo lógico de la fundación compartida original; no cubre las migraciones posteriores de plataforma, borrado lógico, auditoría global, usuarios/roles/permisos, adenda de legajo ni portal, y menciona roles ya eliminados. La ubicación física cambió con [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md): lo implementado vive en `db/migrations/global/` (control plane en `public`) y `db/migrations/tenant/` (templates del schema `tenant_<slug_seguro>_<uuid12>` de cada institución); `supabase/migrations/` es solo referencia legacy. El resumen operativo está en [CEREBRO.md](CEREBRO.md).

## Ubicación física actual (ADR 0020)

- **Control plane (`public`):** `tenants` (sin `configuracion` operativa en la línea nueva), `usuarios`, `usuario_institucion`, `membresias`, `roles`, `permisos`, `rol_permiso`, `roles_plataforma`, `auditoria_plataforma` y `ruteo_credenciales`.
- **Schema tenant (`tenant_<slug_seguro>_<uuid12>`):** `configuracion`, `auditoria`, `idempotencia`, `validaciones_registro_usuario` (pack núcleo); `profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales` (pack legajos); `contenidos` (pack portal). Las tablas de las secciones de etapas 2, 4 y 5 de este documento **no existen todavía en ningún schema**: son diseño planificado y su pack se agregará al template tenant cuando se implemente cada etapa.
- Las columnas que este documento asigna a cada tabla siguen siendo la referencia lógica; lo que cambió es dónde vive físicamente cada una y que ninguna tabla operativa está en `public`.

## Modelo lógico de fundación

Schema de fundación de la línea legacy (`supabase/migrations/20261208120000_init_multitenant.sql`, hoy solo referencia histórica). Cubre las cinco etapas con las columnas que salen de la propuesta y de la referencia de turnos. Donde el documento no precisa un campo, no hay columna suelta: o va en un `jsonb` marcado, o está en [preguntas abiertas](preguntas-abiertas.md).

Identificadores `uuid` (`gen_random_uuid()`). Fechas de negocio en `timestamptz`. Montos en `numeric`. Textos en `text`.

## Diagrama

```mermaid
erDiagram
  tenants ||--o{ membresias : tiene
  tenants ||--o{ profesionales : tiene
  profesionales ||--o{ documentos : adjunta
  tipos_documento ||--o{ documentos : clasifica
  profesionales ||--o{ credenciales : emite
  profesionales ||--o{ horarios : ofrece
  profesionales ||--o{ bloqueos : bloquea
  profesionales ||--o{ turnos : atiende
  pacientes ||--o{ turnos : reserva
  turnos ||--o{ ocupaciones_agenda : ocupa
  bloqueos ||--o{ ocupaciones_agenda : ocupa
  turnos ||--o{ notificaciones : avisa
  pacientes ||--o{ historias_clinicas : tiene
  profesionales ||--o{ historias_clinicas : escribe
  historias_clinicas ||--o{ entradas_historia : contiene
  entradas_historia ||--o{ fichas_graficas : marca
  profesionales ||--o{ cuotas : adeuda
  tenants ||--o{ movimientos : registra
  tenants ||--o{ contenidos : publica
```

## Plataforma

**tenants.** `slug` público, `nombre`, `tipo` (`colegio` o `servicio`), `zona_horaria` IANA obligatoria, `configuracion` jsonb sin secretos. (2026-12-10: con ADR 0020 la configuración operativa pasó a `<schema>.configuracion(datos)` y `tenants` sumó `schema_nombre` y `estado_provisionamiento`.)

**membresias.** `user_id` (el id de Supabase Auth, sin FK), `rol` (`presidencia`, `secretaria`, `tesoreria`, `comision`, `profesional`, `paciente`). Una persona puede tener más de un rol en el mismo tenant. El público no tiene fila. (2026-12-09: el rol `comision` fue eliminado y se sumaron `administrador_institucion` y `administrador_plataforma`; ver [roles y permisos](roles-y-permisos.md).)

## Etapa 1 — Legajos y credencial

**profesionales.** `nombre_completo`, `matricula` única por tenant, `estado_habilitacion` (`habilitado`, `no_habilitado`, `pendiente`), `user_id` opcional, `datos` jsonb para lo que traigan las planillas y todavía no tenga columna. El desglose nombre/apellido, domicilio y contacto no está cerrado: no hay columnas para eso.

**tipos_documento.** Catálogo por tenant (`codigo`, `nombre`, `obligatorio`). Vacío hasta que el Colegio pase la lista. No se sembró un prontuario de ejemplo.

**documentos.** `estado` `presentado` o `faltante`, `anio` opcional (el prontuario es anual; no todo documento tiene que tener año), `storage_path`, `presentado_en`. "Qué falta" es un tipo obligatorio sin presentado, o una fila `faltante`.

**credenciales.** `token_verificacion` único y opaco, `revocada_en`. La función de verificación devuelve nombre, matrícula, booleano de habilitación y nombre del tenant. (2026-12-10: la función vive en cada schema tenant y el token se rutea por el índice opaco `public.ruteo_credenciales`.)

**padron_publico.** Vista con `security_invoker` en la fundación original: id, nombre, matrícula y tenant, solo si `habilitado`. (2026-12-10: hoy es la función `padron_publico` del schema tenant, sin `id` en la respuesta.)

## Etapa 2 — Turnos

**pacientes.** `documento_tipo` (default `DNI`), `documento_numero`, `nombre_completo` opcional, `telefono` opcional, `foto_path` opcional. El teléfono hace falta para WhatsApp y la foto se mencionó como apoyo visual y como identificador; cuándo se piden no está cerrado.

**horarios.** Franja semanal por profesional. No es una ocupación.

**bloqueos.** Intervalo cerrado en el que no se reserva.

**turnos.** `inicio`, `fin`, `estado` (`nuevo`, `reservado`, `confirmado`, `cancelado`), `origen` (`web`, `whatsapp`, `admin`), `google_event_id` opcional. Libre no se persiste.

**ocupaciones_agenda.** Una fila por turno no cancelado o por bloqueo. Restricción de exclusión: no hay dos intervalos solapados del mismo profesional y tenant. Los triggers mantienen la fila. Ver [ADR 0006](adr/0006-turnos-sin-superposicion.md).

**notificaciones.** `canal` (`whatsapp` o `email`), `plantilla`, `programada_para`, `estado`, `intentos`, `ultimo_error`. Sirve para el día anterior y también para 24 h y 2 h, cuando se defina cuáles se envían. No hay offsets sembrados.

## Etapa 3 — Portal

**contenidos.** `tipo` (`autoridad`, `legislacion`, `curso`, `evento`), `titulo`, `cuerpo`, `publicado`, `inicio`, `fin`, `abierto_otras_provincias`. No hay tabla de inscripciones: el criterio pide que alguien de otra provincia pueda conocer la capacitación, no anotarse.

## Etapa 4 — Historia clínica

**historias_clinicas.** Una por (`tenant`, paciente, profesional). RLS: `profesional_id` igual a `app.current_profesional_id`. Es la lectura estricta de "solo el profesional autorizado". Si la historia debe compartirse, se cambia esta restricción y queda anotado como pregunta.

**entradas_historia.** Nota de una atención.

**fichas_graficas.** `zona` texto libre hasta que exista el catálogo del pie, más `detalle`.

El directorio `pacientes` (DNI, teléfono, foto) hoy es visible para cualquier `app_user` del tenant. La nota clínica no. Achicar el directorio es parte de cerrar la matriz de roles.

## Etapa 5 — Economía

**movimientos.** `tipo` (`ingreso` o `gasto`), `concepto`, `monto`, `fecha`. `app_user` solo inserta y lee. El estado de fondos es la suma, no una tabla de saldo. Ningún monto de ejemplo vive en el seed.

**cuotas.** `periodo` texto (el formato está abierto), `estado` (`pendiente` o `pagada`), `monto` nulo hasta que el Colegio fije el valor. No hay estado "vencida": no está pedido.

## Índices y borrado

Hay índice para cada clave foránea y un índice parcial de profesionales habilitados y de notificaciones pendientes o fallidas. Los borrados de padres son `RESTRICT`, salvo la ocupación, que cae en cascada si se borra el turno o el bloqueo. El flujo normal no borra turnos: los cancela.
