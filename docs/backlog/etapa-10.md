# Backlog — Etapa 10, correos institucionales (propuesta)

Estado al 2026-12-14: **propuesta registrada, no iniciada**. No implementar hasta la aprobación de la etapa y la decisión de proveedor. No hay migraciones, endpoints ni drivers; este archivo es solo el diseño conversado.

## Decisiones de diseño ya cerradas

- [x] Casillas reales y separadas (2026-12-14): cada profesional tiene un buzón propio con credenciales independientes, no un reenvío a su correo personal. Cloudflare Email Routing queda descartado como solución final porque solo reenvía.
- [x] Esquema transitorio de reenvío (2026-12-14): hasta que la etapa se apruebe y haya proveedor, las direcciones institucionales reenvían al correo personal de cada profesional (Cloudflare Email Routing). Las direcciones publicadas sobreviven a la migración futura: al pasar a casillas reales solo cambian los MX del dominio, la dirección sigue siendo la misma y no hay contenido que migrar porque el buzón nunca existió en la institución.
- [x] El driver contempla los dos modos (2026-12-14): el diseño del driver de proveedor tiene que cubrir tanto provisionamiento de casillas reales como de reglas de reenvío, porque Cloudflare expone API de Email Routing y el esquema transitorio también podría llegar a gestionarse desde el panel.
- [x] Gestión desde el panel del sistema (2026-12-14): el alta, la suspensión, el reseteo de contraseña y los aliases los opera la institución (administrador de la institución o secretaría) desde el panel, no desde la consola del proveedor.
- [x] Backend neutro de dominio (2026-12-14): el backend sirve a varias instituciones y no queda atado al dominio de ninguna; el subdominio `api` que se había asignado de prueba al proyecto del backend se desasignó el mismo día.
- [x] Driver de proveedor intercambiable (2026-12-14): mismo patrón que `AUTH_DRIVER`/`DB_DRIVER`; el dominio no conoce al proveedor.
- [x] Titularidad de la cuenta del proveedor (2026-12-14): la abre y la paga la institución; el sistema solo consume la API key por entorno.
- [x] Multi-institución por configuración de tenant (2026-12-14): el dominio de correo de cada institución vive en `<schema>.configuracion(datos)`; un solo despliegue gestiona los dominios de todos los tenants.

## Preguntas abiertas

- PA-10.1: proveedor definitivo. Candidatos evaluados: Migadu (precio plano, casillas y dominios ilimitados, API REST completa, webmail austero), Zoho Mail (costo por casilla, apps pulidas), Google Workspace (mejor experiencia y API, costo prohibitivo para el padrón). El responsable lo consulta con la comisión. Comparación de costos fuera del repositorio.
- PA-10.2: forma de la dirección. ¿`nombre.apellido@dominio`? ¿Qué pasa con homónimos (sufijo con matrícula, segundo nombre)? ¿Puede el profesional pedir un alias?
- PA-10.3: cobertura del alta. ¿Todo el padrón habilitado recibe casilla automáticamente o solo quien la solicita? ¿Autoridades y personal administrativo sin legajo reciben casillas institucionales (secretaría, presidencia)?
- PA-10.4: ciclo de baja. Al darse de baja el legajo: ¿suspensión inmediata o gracia? ¿Cuánto tiempo se preserva el contenido del buzón antes de la eliminación definitiva? ¿Quién puede recuperar correos de un buzón suspendido?
- PA-10.5: reseteo de contraseña. ¿Lo ejecuta solo la institución desde el panel o el profesional puede autogestionarlo con el proveedor? ¿Se entrega la contraseña inicial por un canal seguro o se fuerza cambio en el primer ingreso?
- PA-10.6: operación de DNS por institución. Verificar el dominio en el proveedor exige registros MX/SPF/DKIM en el DNS de cada institución. ¿Quién los carga (la institución con guía, o asistido)? ¿El sistema valida la configuración antes de provisionar?
- PA-10.7: envío transaccional del sistema. Si en el futuro el sistema envía correos propios (notificaciones, verificación), ¿usa el mismo proveedor o uno transaccional dedicado? Pieza separada de esta etapa.
- PA-10.8: migración de contactos. ¿La casilla institucional pasa a ser el correo de contacto oficial del legajo y del padrón público, reemplazando al personal?

## Implementación

No hay issues abiertos. Cuando se apruebe y haya proveedor: spec verificable en `docs/specs/`, migración de configuración de dominio por tenant, módulo `correos-institucionales` con driver, endpoints de administración auditados, UI del frontend y provisionamiento por evento de legajo. Revalidar el diseño contra ADR 0020 antes de escribir código.

Criterios: [etapa 10](../roadmap/etapa-10-correos-institucionales.md).
