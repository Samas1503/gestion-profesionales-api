# Backlog — Etapa 10, correos institucionales (propuesta)

Estado al 2026-12-24: **propuesta especificada, no iniciada**. No implementar hasta la aprobación de la etapa y la decisión de proveedor. No hay migraciones, endpoints ni drivers; este archivo resume el diseño conversado y remite a la spec. El reenvío transitorio puede operarse manualmente fuera del sistema, pero no cumple el diseño final de casillas reales.

## Decisiones de diseño ya cerradas

- [x] Casillas reales y separadas (2026-12-14): cada profesional tiene un buzón propio con credenciales independientes, no un reenvío a su correo personal. Cloudflare Email Routing queda descartado como solución final porque solo reenvía.
- [x] Esquema transitorio de reenvío (2026-12-14): hasta que la etapa se apruebe y haya proveedor, las direcciones institucionales reenvían al correo personal de cada profesional (Cloudflare Email Routing). Las direcciones publicadas sobreviven a la migración futura: al pasar a casillas reales solo cambian los MX del dominio, la dirección sigue siendo la misma y no hay contenido que migrar porque el buzón nunca existió en la institución.
- [x] El driver contempla los dos modos (2026-12-14): el diseño del driver de proveedor tiene que cubrir tanto provisionamiento de casillas reales como de reglas de reenvío, porque Cloudflare expone API de Email Routing y el esquema transitorio también podría llegar a gestionarse desde el panel.
- [x] Gestión desde el panel del sistema (2026-12-14): el alta, la suspensión, el reseteo de contraseña y los aliases los opera la institución (administrador de la institución o secretaría) desde el panel, no desde la consola del proveedor.
- [x] Backend neutro de dominio (2026-12-14): el backend sirve a varias instituciones y no queda atado al dominio de ninguna; el subdominio `api` que se había asignado de prueba al proyecto del backend se desasignó el mismo día.
- [x] Driver de proveedor intercambiable (2026-12-14): mismo patrón que `AUTH_DRIVER`/`DB_DRIVER`; el dominio no conoce al proveedor.
- [x] Titularidad de la cuenta del proveedor (2026-12-14): la cuenta es institucional; el sistema solo consume credenciales de API configuradas por entorno/tenant.
- [x] Multi-institución por configuración de tenant (2026-12-14): el dominio de correo de cada institución vive en `<schema>.configuracion(datos)`; un solo despliegue gestiona los dominios de todos los tenants.
- [x] PA-10.2 — La dirección es `nombre.apellido` normalizado, username privado (2026-12-14, revisada el mismo día): la casilla se forma con el nombre y apellido del profesional en minúsculas, sin acentos ni ñ. El sistema verifica unicidad al provisionar y ante homónimos aplica un sufijo determinístico (inicial del segundo nombre; si persiste, un número). El username del sistema permanece privado e interno y no se expone. La primera versión de esta decisión usaba el username como dirección, pero como la casilla es contacto público (PA-10.8) eso exponía el identificador de login del panel sin ganar nada a cambio: la unicidad controlada resuelve los homónimos igual, y el nombre y apellido ya son públicos en el padrón, así que la dirección no filtra información nueva. Las casillas de rol (`secretaria@`, `presidencia@`, `tesoreria@`) son la excepción a la regla: no pertenecen a un usuario sino a la institución y se reasignan cuando cambian las autoridades.
- [x] PA-10.3 — Cobertura automática con casillas de rol (2026-12-14): todo profesional recibe su casilla al habilitarse el legajo (alta automática), y la institución además tiene casillas de rol para autoridades y personal.
- [x] PA-10.4 — Baja con suspensión inmediata y preservación de 90 días (2026-12-14): al darse de baja el legajo la casilla se suspende el mismo día (no recibe ni envía), el contenido se preserva 90 días por trámites en curso y después se elimina definitivamente. Solo la institución puede reactivarla dentro de ese plazo.
- [x] PA-10.5 — Contraseñas en modo mixto (2026-12-14): el profesional autogestiona su contraseña con el proveedor por defecto y la institución actúa como respaldo desde el panel cuando no puede. La contraseña inicial la genera el sistema y se fuerza cambio en el primer ingreso.
- [x] PA-10.6 — DNS asistido por el desarrollador (2026-12-14): la puesta en marcha de cada institución incluye la carga asistida de los registros MX/SPF/DKIM; el sistema valida la configuración del dominio antes de provisionar casillas y rechaza provisionar sobre un dominio no verificado.
- [x] PA-10.7 — Correos del sistema por proveedor transaccional dedicado (2026-12-14): si el sistema envía correos propios (notificaciones, verificación de cuentas), van por un proveedor transaccional separado de las casillas, para no mezclar reputación ni consumir las cuotas compartidas de envío del correo de las personas.
- [x] PA-10.8 — La casilla institucional es el contacto oficial público (2026-12-14): reemplaza al correo personal en el padrón público y en la credencial; los correos personales quedan solo como dato interno del legajo. La dirección se deriva de datos ya públicos en el padrón (nombre y apellido); el username permanece privado (PA-10.2).

## Preguntas abiertas

- PA-10.1: proveedor definitivo. Candidatos evaluados: Migadu, Zoho Mail y Google Workspace. La comparación funcional, operativa, económica y contractual se mantiene fuera del repositorio; la decisión la toma la institución. Las demás preguntas (PA-10.2 a PA-10.8) quedaron resueltas el 2026-12-14 y pasaron a decisiones cerradas. La implementación puede avanzar en diseño de driver y validaciones sin proveedor, pero no en provisionamiento real.

## Implementación

No hay issues abiertos. La spec conceptual completa está en [etapa-10-correos-institucionales.md](../specs/etapa-10-correos-institucionales.md). Cuando se apruebe y haya proveedor: migración de configuración de dominio por tenant, módulo `correos-institucionales` con driver, endpoints de administración auditados, UI del frontend y provisionamiento por evento de legajo. Revalidar el diseño contra ADR 0020 antes de escribir código.

Criterios: [etapa 10](../roadmap/etapa-10-correos-institucionales.md).
