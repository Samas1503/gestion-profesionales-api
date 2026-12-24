# Etapa 10 — Correos institucionales

Estado al 2026-12-24: **propuesta especificada, no implementar hasta su aprobación y la decisión de proveedor.** El esquema transitorio de reenvío puede seguir operándose manualmente fuera del sistema; no equivale a casillas reales.

Decisión del responsable del 2026-12-14: cada profesional colegiado tiene una casilla institucional real y separada de su correo personal (por ejemplo `nombre.apellido@<dominio-de-la-institucion>`), y la institución la gestiona desde el panel de administración del sistema. No es reenvío hacia casillas personales: son buzones propios con credenciales independientes.

## Objetivo previsto

Cuando se apruebe, el sistema provisiona y administra las casillas institucionales del padrón a través de un proveedor externo de correo con API: alta al habilitarse el legajo (o alta manual), suspensión al darse de baja, reseteo de contraseña, aliases y baja definitiva, todo auditado. Cada institución declara el dominio de correo de sus casillas en la configuración de su tenant; el sistema es multi-institución y gestiona los dominios de todas desde el mismo panel, sin que el backend quede atado al dominio de ninguna (decisión del responsable del 2026-12-14).

El sistema **no autentica** las casillas: el profesional entra al webmail o a su cliente de correo con las credenciales del proveedor. El sistema solo las provisiona y administra por API.

## Alcance previsto

- Módulo de correo institucional con driver de proveedor intercambiable (mismo patrón que `AUTH_DRIVER`/`DB_DRIVER`): la lógica de ciclo de vida vive en el dominio y el driver traduce a la API del proveedor elegido.
- Ciclo de vida vinculado al legajo: habilitación → provisionamiento; baja → suspensión y eventual eliminación diferida. Operaciones manuales desde el panel para casos especiales (autoridades, personal administrativo sin legajo).
- UI de administración en el frontend del tenant: padrón de casillas con estado, acciones de alta/suspensión/reseteo/alias, toda consulta auditada.
- Mapeo tenant → dominio de correo en `<schema>.configuracion(datos)`, con validación de que el dominio esté verificado en el proveedor antes de provisionar.
- Sin tablas ni endpoints por ahora. Sin precios ni condiciones comerciales de proveedores en el repositorio.

## Relación con otras piezas

- **Envío transaccional del sistema** (que el sistema mismo mande correos, por ejemplo notificaciones): es una pieza distinta de esta etapa, con su propio proveedor de envío. Puede compartir dominio pero no depende de las casillas. Queda registrada como trabajo relacionado, no como parte del alcance previsto.
- **Etapa 2 (agenda)**: los recordatorios hoy salen por WhatsApp; el correo institucional no los reemplaza.

## Proveedor: decisión pendiente

Candidatos evaluados el 2026-12-14, sin decisión todavía (el responsable lo consulta con la comisión):

- **Migadu**: precio plano por cuenta con casillas y dominios ilimitados y API REST completa de aprovisionamiento. Encaja con la visión multi-institución porque agregar instituciones no multiplica el costo. Webmail austero; cuotas de envío compartidas por cuenta.
- **Zoho Mail**: costo por casilla con webmail y apps pulidas; API de administración disponible pero más burocrática. El costo crece con cada institución y cada profesional.
- **Google Workspace**: la mejor experiencia de usuario y la mejor API, con costo por casilla prohibitivo para un padrón completo.

La comparación de costos concretos no va en el repositorio (regla de precios); la tiene el responsable. La cuenta del proveedor la abre y paga la institución, nunca el desarrollador.

Detalle operativo en el [backlog de la etapa 10](../backlog/etapa-10.md) y especificación completa en la [spec de la etapa 10](../specs/etapa-10-correos-institucionales.md).
