# Glosario

Términos del dominio y de esta base. Los códigos de la base van sin acento y en minúscula.

## Del Colegio y de la atención

**Bloqueo.** Intervalo en el que un profesional no atiende. Ocupa la agenda igual que un turno y por eso no se puede reservar encima.

**Cancelado.** Estado terminal de un turno que ya no ocupa el hueco. La fila del turno se conserva. Es parte del ciclo implementado y también del ciclo canónico objetivo del 2026-12-26; en interfaz puede mostrarse como «cancelada».

**Chatbot.** Conversación por WhatsApp para pedir y gestionar turnos, implementada en backend con flujo guiado y proveedor simulado/Meta. Los textos finales y la verificación operativa de Meta siguen pendientes.

**Colegio.** Tenant de tipo `colegio`. El primero en producción es el Colegio de Podólogos de la Provincia de Jujuy.

**Código de acceso.** Identificador opaco y único que recibiría un paciente validado para autogestionarse. No es el DNI. Está especificado para la iteración de tipos/validación de la etapa 2, **sin implementar**. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).

**Comisión.** 2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.

**Comprobante interno.** Constancia del Colegio por un cobro, sin validez fiscal (no es factura AFIP). La emitirían las inscripciones pagas de cursos cuando se implementen; numeración y formato están en PA-3.11.

**Correo institucional.** Casilla real del dominio de una institución, administrada por la institución a través de un proveedor externo con API. En el diseño final de la etapa 10 no es un reenvío ni una cuenta del sistema; el profesional entra al webmail/cliente del proveedor. Propuesta sin implementar. Ver [spec etapa 10](specs/etapa-10-correos-institucionales.md).

**Casilla de rol.** Casilla institucional funcional, por ejemplo `secretaria@` o `presidencia@`, que pertenece a la institución y se reasigna cuando cambian las autoridades. No depende del nombre ni del username de una persona. Propuesta de la etapa 10, sin implementar.

**Confirmado.** Estado de un turno cuya asistencia fue confirmada por el paciente o por un circuito autorizado. En la implementación, Confirmo pasa `nuevo`/`reservado` a `confirmado`; en el ciclo objetivo del 2026-12-26 los orígenes propuestos son `reservado` y `modificado`. En interfaz puede mostrarse como «confirmada».

**Convocatoria.** Condiciones de inscripción de un curso: ventana de apertura/cierre, destinatarios, cupo opcional y costo. Diseño especificado de la etapa 3, sin implementar. Ver [anexo de la etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).

**Credencial.** Identificación del matriculado con un QR. El QR lleva un token opaco, no la matrícula.

**Cuota.** Obligación de un matriculado en un período (etapa 5). No confundir con la comisión por uso de la etapa 6. El valor y el formato del período no están definidos. `monto` puede ser nulo.

**DNI.** Documento con el que el paciente pide turnos y uno de los identificadores posibles de ingreso con contraseña propia. En pacientes la columna admite otro `documento_tipo`.

**Declaración jurada de lugar de atención.** Declaración funcional de la etapa 3, decidida el 2026-12-26 y sin implementar: cada profesional declara consultorio/s donde atiende o si realiza tratamientos a domicilio. Es una constancia interna/legal para el Colegio, no un dato que se publique completo. Texto exacto y modalidad de firma quedan en PA-3.18.

**Disertante.** Persona que dictaría un curso en el diseño de convocatorias. Puede ser externa al Colegio o una matriculada del tenant. Funcionalidad especificada, sin implementar. Ver [anexo de la etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).

**Dictado por voz.** Etapa 7, planificada: el profesional dicta la entrada de la historia clínica y la IA que él mismo contrata la transcribe a un borrador que revisa antes de confirmar. Nada entra a la historia sin revisión humana. Ver [spec etapa 7](specs/etapa-7-dictado-por-voz-con-ia-propia.md).

**Especialidad.** Área de práctica declarada y validada del profesional (pie diabético, heridas, ortopodología, biomecánica u otra). Al inicio no se muestran: todos ejercen podología general (ADR 0022). Se activan en la etapa 9. No confundir con la especialidad de una plantilla de historia clínica, que indica a qué disciplina aplica la plantilla.

**Ficha gráfica.** Registro de la zona afectada en el pie, diseñado para la etapa 4. No está implementada ni existe catálogo de zonas en la base actual.

**Geblix.** Sistema histórico de agenda/gestión del que se migra. Decisión 2026-12-26: no hay convivencia objetivo; se migra completamente a esta plataforma. Export, fecha de corte y verificación histórica son operativos pendientes. La cuestión de historias clínicas es separada y pertenece a la etapa 4.

**Habilitado.** Matriculado que el Colegio considera en condiciones de ejercer. Valores: `habilitado`, `no_habilitado`, `pendiente`. Solo `habilitado` entra al padrón público y hace que la verificación del QR responda que sí.

**Historia clínica.** Registro de la atención de un paciente, diseñado para la etapa 4 y todavía no implementado. El diseño actual propone una por paciente y profesional del tenant; si debe compartirse, la regla cambiará antes de implementar.

**Horario.** Franja semanal en la que un profesional atiende. `dia_semana` 1 es lunes y 7 es domingo. No ocupa la agenda por sí solo: Libre se calcula.

**Inscripción.** Registro de una persona en la convocatoria de un curso, según el diseño especificado de la etapa 3. Funcionalidad sin implementar. Ver [anexo de la etapa 3](specs/etapa-3-anexo-inscripciones-y-convocatorias.md).

**Legajo.** Expediente digital del matriculado: identidad, matrícula, habilitación y documentos. Los campos sueltos que todavía no se conocen van en `profesionales.datos`.

**Libre.** Hueco que se puede reservar. No es una fila: es horario menos ocupaciones.

**Matrícula.** Identificador del profesional dentro del Colegio. Única por tenant.

**Matriculado.** Profesional inscripto. Código de rol, cuando tiene cuenta: `profesional`. «Matriculado» es palabra de interfaz y de dominio, no un código de rol: en la base, la API y el frontend el código es `profesional`.

**Modificado.** Estado técnico propuesto del ciclo canónico de turno decidido el 2026-12-26, todavía sin implementar: el turno vigente fue reprogramado o modificado antes de su cierre. Si será un estado persistente o solo evento/historial queda en PA-2.14. En interfaz puede mostrarse como «modificada».

**Nuevo.** Estado inicial de la implementación vigente de un turno recién reservado; al reprogramar vuelve a `nuevo` hasta confirmarse. Decisión 2026-12-26 pendiente de implementación: desaparece del modelo objetivo y los datos existentes deben migrar a `reservado`.

**Ocupación.** Fila de `ocupaciones_agenda` que impide otro turno o bloqueo en el mismo intervalo.

**Paciente.** Persona que saca turno. Muchos son adultos mayores y a veces reserva un familiar. Código de rol, si tiene cuenta: `paciente`. La reserva por DNI no exige que ya tenga usuario.

**Padrón.** Listado de matriculados habilitados que puede consultar el público. Sale de la vista `padron_publico`.

**Presidencia.** Autoridad del Colegio. Código: `presidencia`.

**Prontuario.** Documentación que el Colegio pide para el legajo. La periodicidad anual y la lista exacta de piezas/obligatoriedad siguen pendientes en PA-1.1 y PA-1.13; la semilla ficticia no es fuente institucional.

**Público.** Cualquier persona sin sesión. Verifica un QR, mira el padrón, autoridades, legislación y capacitaciones. No tiene fila en `membresias`.

**Queja o sugerencia.** Manifestación que un profesional matriculado envía a la comisión directiva. Visible solo para presidencia y los roles que la comisión defina (ADR 0024); nunca pública. Ver [anexo de la etapa 3](specs/etapa-3-anexo-quejas-y-sugerencias.md).

**Realizado.** Estado terminal objetivo de un turno cerrado por el profesional como atendido. No está implementado; forma parte del ciclo canónico decidido el 2026-12-26. En interfaz puede mostrarse como «realizada».

**Reservado.** En la implementación vigente, estado conservado en el CHECK por compatibilidad que ningún flujo asigna. En el ciclo canónico objetivo del 2026-12-26 sí sobrevive como estado inicial de todo turno y reemplaza a `nuevo`; la migración está pendiente. En interfaz puede mostrarse como «reservada».

**Secretaría.** Quien actualiza contenidos y opera el Colegio junto con las autoridades. Código: `secretaria`.

**Servicio.** Tenant de tipo `servicio`: un prestador que no es un colegio, si más adelante se suma uno.

**Solicitud de matriculación.** Pedido público de alta de una persona recién egresada que quiere matricularse, con documentos de respaldo, teléfono y mail. La resuelven presidencia o secretaría. Reunión del 2026-12-13; ver [spec etapa 3](specs/etapa-3-portal-publico.md).

**Tesorería.** Quien lleva fondos, recaudación, gastos y, en la etapa 5, el estado de las cuotas. También accede a legajos según la propuesta. Código: `tesoreria`.

**Tipo de turno.** Clase de atención con duración propia, configurable por cada profesional (ADR 0026). Está especificado para la iteración de la etapa 2, **sin implementar**. Ver [spec etapa 2](specs/etapa-2-agenda-de-turnos.md).

**Validación de paciente.** Marca organizativa prevista para la iteración de pacientes de la etapa 2, todavía sin implementar. Decisión 2026-12-26: la realiza manualmente el profesional propio; el OTP solo verifica posesión del canal/contacto para el portal. No confundir con validación de usuarios de institución ni con validación de formación.

**Turno.** Reserva de un paciente con un profesional, con inicio y fin. No puede solaparse con otra ocupación activa de ese profesional.

**Vencido.** Estado objetivo propuesto para un turno cuyo horario pasó sin cancelación ni cierre de atención. No está implementado; su regularización y relación exacta con inasistencia quedan en PA-2.13/PA-2.14. En interfaz puede mostrarse como «vencida».

## De la plataforma

**app_metadata.** Concepto de proveedores externos de Auth: datos de autorización que solo escribe el servidor. La autenticación propia actual no lo usa para autorizar; si aparece una federación futura, tampoco reemplaza membresías/permisos en base.

**app_user.** Rol lógico de Postgres con el que corre la API. No saltea RLS. En PGlite se asume con `SET LOCAL ROLE` dentro de cada transacción; en Neon la conexión pooled de runtime usa ese rol login y además cada transacción ejecuta `SET LOCAL ROLE app_user` como defensa en profundidad.

**Bitácora.** Sección de [CEREBRO.md](CEREBRO.md) donde cada sesión deja una entrada corta.

**Administrador de plataforma.** Rol fuera de la RLS por tenant y fuera de `membresias`, con código `administrador_plataforma`. La tabla `roles_plataforma` ya existe en la base de fase 1 y hay un usuario ficticio de desarrollo, pero no hay endpoints ni funciones de la etapa 6. En el diseño, consulta el reporte de comisión por uso entre instituciones y es el único que crea y edita contratos y facturas de plataforma. Sus acciones se auditan en `public.auditoria_plataforma`. Ver [spec etapa 6](specs/etapa-6-comision-por-uso.md).

**Comisión por uso.** Etapa 6, planificada. Suscripción de plataforma por asociado activo, cobrada a cada institución (tenant) mediante un contrato semestral o anual y facturas mensuales con una línea por asociado activo del mes. Se cobra por Mercado Pago, con destino a la cuenta del responsable (integración planificada). Es distinta de la cuota del Colegio (etapa 5): la paga el tenant al desarrollador de la plataforma. Sin valores en el repositorio.

**Usuario activo.** Para la comisión por uso (etapa 6), cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece. La validación del registro la hace `administrador_institucion` o `secretaria`, y queda en `validaciones_registro_usuario` con quién, con qué rol y cuándo. Para contar y facturar también hace falta una solicitud de alta de socio aprobada (2026-12-08); ver **Socio activo**. Se cuenta en la corrida de conteo de los días 1 a 7 de cada mes.

**Administrador de la institución.** Rol de tenant (código `administrador_institucion`) en `membresias`. Ya existe en la matriz y en el seed: valida registros junto con `secretaria` y designa personal administrativo. Sus funciones de la etapa 6 (ver contratos/facturas de plataforma y pedir altas de socios) siguen planificadas. Distinto de `administrador_plataforma`.

**Auditoría de plataforma.** Tabla `public.auditoria_plataforma`, ya implementada con ADR 0020: registra los eventos sin tenant, cross-tenant, de autenticación inicial y de administración de plataforma. La auditoría operativa de cada institución queda aparte, en la tabla `auditoria` de su schema tenant.

**Contrato de plataforma.** Etapa 6, planificada. Acuerdo semestral o anual entre el responsable y una institución, con vigencia y un monto mensual por asociado como campo configurable. Lo crea y edita solo `administrador_plataforma`; presidencia, secretaría, tesorería y el administrador de la institución lo ven en solo lectura.

**Factura de plataforma.** Etapa 6, planificada. Factura mensual emitida bajo un contrato de plataforma, con una línea por cada asociado activo del mes (foto del mes). Distinta de las cuotas del Colegio (etapa 5).

**Socio activo.** Etapa 6, planificada. Socio de la institución con acceso al sistema, validación vigente de su institución y solicitud de alta de socio aprobada. Es lo que se cuenta y se factura.

**Personal administrativo.** Usuarios de una institución con roles de personal, por ejemplo `secretaria` o `tesoreria`, designados directamente por `administrador_institucion`, sin solicitud de alta ni aprobación de plataforma. No cuentan como socios activos ni se facturan, salvo que la persona también sea socia: en ese caso pasa por la solicitud de alta normal (2026-12-08).

**Solicitud de alta de socio.** Etapa 6, planificada. Pedido de `administrador_institucion` para agregar un socio al sistema o al contrato, que `administrador_plataforma` aprueba o rechaza respetando las fechas acordadas (vigencia del contrato, ventana de conteo de los días 1 a 7 y día de corte de las altas fuera de fecha, `dia_corte_altas`, por defecto 15). El socio obtiene acceso al aprobarse. Tabla planificada `solicitudes_alta_socio`.

**Membresía.** Vínculo entre un usuario de la plataforma, un tenant y un rol. La pertenencia y validación de la persona en la institución está aparte, en `usuario_institucion`: una membresía solo habilita acceso si el usuario está activo y validado.

**RLS.** Row Level Security. Postgres filtra las filas según la política, además de lo que haga la API. En esta base la política compara `tenant_id` con `app.current_tenant_id()`.

**service_role.** Clave histórica de Supabase que saltea RLS. No se usa en esta API ni en el frontend.

**Fase 1.** Coordinación histórica documentada en [plan-fase-1.md](plan-fase-1.md): cubrió etapa 0, etapa 1 con adenda y etapa 3; después se implementó también la etapa 2. No usar ese plan como estado vigente sin contrastarlo con el cerebro.

**PGlite.** Postgres embebido en WASM usado para desarrollo local y tests de la fase 1. Corre las migraciones y la RLS sin Docker ni servicios externos. Prohibido en producción.

**DbDriver.** Interfaz de acceso a base elegida por `DB_DRIVER`. Implementados: `pglite` para desarrollo/tests y `neon` para Postgres administrado. Supabase ya no es driver de base.

**Driver de correo institucional.** Adaptador conceptual de la etapa 10 entre el dominio y un proveedor de correo: verifica dominio y traduce altas, suspensiones, reactivaciones, reseteos, aliases, eliminaciones o reglas de reenvío. El dominio no conoce la API concreta del proveedor. No existe implementación.

**Modo reenvío.** Esquema transitorio de la etapa 10 en el que una dirección institucional reenvía al correo personal mediante un proveedor como Cloudflare Email Routing. No es una casilla real ni cumple el diseño final; puede preservar la dirección publicada hasta migrar a modo `casillas`.

**AuthDriver.** Interfaz de emisión/verificación de tokens elegida por `AUTH_DRIVER`. Implementados: `dev` para local/tests y `propio` para producción con contraseña argon2id. `supabase` es stub histórico/alternativa futura.

**Auth dev.** Autenticación local de desarrollo: JWT HS256 firmado con `DEV_AUTH_SECRET`, `sub` igual al UUID de un usuario ficticio y vencimiento de 8 horas. Prohibida en producción.

**Cifrado envelope.** Esquema en el que cada secreto se cifra con una clave aleatoria de datos (DEK) y esa DEK se cifra o envuelve con una clave maestra (KEK) custodiada fuera de la base, idealmente en un KMS o secret manager. Es el esquema elegido para refresh tokens de Google Calendar en la etapa 2. Ver [ADR 0019](adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md).

**Calendario de aplicación.** Calendario secundario que la aplicación crea dentro de la cuenta de Google de un profesional para reflejar turnos. No es el calendario principal ni un calendario compartido del Colegio; la base sigue siendo la fuente de verdad. Ver [anexo Google Calendar](specs/etapa-2-anexo-google-calendar.md).

**Matriz de permisos.** Fuente única en `src/modules/permisos/matriz.ts`: permiso `recurso.accion` × actor con alcance `si`, `propio`, `no` o `a_definir`. Se sincroniza a `permisos` y `rol_permiso`. Sin fila o `a_definir` significa denegado.

**Seed de demo.** Datos ficticios e idempotentes cargados con `npm run db:seed` en la base configurada (PGlite por defecto): dos tenants registrados en control plane, provisionados y sembrados en sus schemas tenant con usuarios dev por rol, legajos y contenidos inventados. Distinto del seed mínimo de CI —un único tenant `dev` de UUID fijo, embebido en `scripts/apply-migrations.sh`— que solo sirve para verificar la línea de migraciones.

**WI-H, WI-R y WI-K.** Work items históricos de cierre de la fase 1 en [plan-fase-1.md](plan-fase-1.md). WI-H y WI-R quedaron sustancialmente cerrados con contrato, documentación runtime y matriz verificada; WI-K queda como deuda de demo/runbook integral, no como guía vigente de implementación.

**Tenant.** Institución dentro de la plataforma. Con ADR 0020 implementado, cada tenant tiene un schema propio `tenant_<slug_seguro>_<uuid12>` para sus datos operativos; además toda tabla tenant conserva `tenant_id` con CHECK fijo y RLS como defensa en profundidad.

**Control plane.** Parte global de la plataforma: identidad, tenants, membresías, roles, catálogos, ruteo y auditoría de plataforma en `public`/`app`. No contiene datos operativos de una institución.

**Schema tenant o data plane.** Schema `tenant_<slug_seguro>_<uuid12>` con los datos operativos y la auditoría de una sola institución, según ADR 0020 y la convención de nombre de ADR 0021. `slug_seguro` es el slug con `-` convertido en `_` y `uuid12` son los últimos 12 hex del UUID interno. No es una frontera física ni reemplaza RLS. Contiene los packs implementados (núcleo, legajos, archivos, portal, agenda/calendario, solicitudes, sugerencias y panel); no se crean tablas de etapas futuras por adelantado.

**user_metadata.** Concepto de proveedores externos como Supabase: datos que el usuario podría editar. No se usan para autorizar en ningún camino.

**Auditoría global.** Cobertura append-only de toda acción del sistema: acción `recurso.accion`, usuario, hora con zona, IP y resultado, sin datos personales ni clínicos. Con ADR 0020 implementado, las acciones de una institución van a `<schema>.auditoria` de su schema tenant y los eventos sin tenant o de plataforma a `public.auditoria_plataforma`; no existe una tabla `public.auditoria` compartida. Ver [ADR 0013](adr/0013-auditoria-global.md) y [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md).

**Borrado lógico.** Eliminar marca la fila con `eliminado_en`, `eliminado_por` y un motivo opcional; la fila no se borra y se puede restaurar. Ver [ADR 0014](adr/0014-borrado-logico.md).

**Permiso.** Código `recurso.accion` que un rol tiene con alcance `si` o `propio`. Sin fila, con `no` o con `a_definir`, denegado. Ver [roles y permisos](roles-y-permisos.md) y **Matriz de permisos**.

**Plantilla de historia clínica.** Definición versionada de secciones y campos que cada institución adapta. Una versión publicada no cambia. Ver [anexo B de la etapa 4](specs/etapa-4-anexo-b-plantillas-configurables.md).

**Código interno de afecciones.** Simbología propia del Colegio de Podólogos: 30 códigos numéricos estables con su símbolo, que el profesional marca en el mapa del pie. Complementa al CIE-10. Solo para profesionales: el paciente y el público nunca lo ven (decisión del 2026-12-09). Ver [ADR 0016](adr/0016-codigo-interno-de-afecciones.md).
