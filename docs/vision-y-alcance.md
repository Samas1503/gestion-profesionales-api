# Visión y alcance

## Qué es

API de gestión para colegios profesionales y prestadores de salud. Es genérica y multi-tenant: cada institución es un tenant, con su propia configuración, y comparte el mismo código y la misma base, con un schema propio por institución dentro de esa base ([ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md)).

El primer tenant previsto es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio vive en [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) y consume esta API bajo `/v1`. Su contexto propio está en el cerebro de ese repositorio (`docs/CEREBRO.md`). Este backend no lo copia.

## Para qué

Concentrar en un solo sistema la información de los matriculados, la verificación de la habilitación, la difusión de capacitaciones, la agenda de turnos, la historia clínica y el control de fondos. La herramienta tiene que poder usarla también una comisión que venga después, y otro colegio o servicio que no sea este.

El orden de construcción es el de la propuesta: cada etapa se entrega probada, con una capacitación breve a quien la vaya a usar. El ritmo se adapta con el Colegio. Al 2026-12-23 las etapas 0, 1, 2 y 3 ya tienen implementación real y despliegue inicial; historia clínica y gestión económica siguen sin implementación de negocio. El [plan-fase-1.md](plan-fase-1.md) queda como referencia histórica de coordinación; el estado vigente se verifica en [CEREBRO.md](CEREBRO.md), [roadmap.md](roadmap.md), los backlogs y el código.

## Qué entra en el sistema completo

- Legajos digitales, con acceso restringido, estado de habilitación y documentación presentada o faltante.
- Credencial con QR y una página pública de verificación que muestra solo lo necesario para confirmar la matrícula.
- Agenda de turnos: reserva simple, recordatorios por WhatsApp, conexión con Google Calendar y uso cómodo desde el celular.
- Portal público: autoridades, legislación, padrón de habilitados, cursos y eventos. Las capacitaciones se piensan abiertas a matriculados de otras provincias.
- Historia clínica digital con ficha gráfica.
- Control de fondos, recaudación, gastos y estado de cuotas.

## Qué no entra

- La propuesta económica y las condiciones de uso o de pago. Este repositorio no lleva montos, aranceles ni acuerdos comerciales.
- Videoconsultas y campañas en redes. En la reunión se mencionaron las videoconsultas como posibilidad posterior, porque hoy existen en Geblix. No forman parte de las cinco etapas.
- Cualquier función que no esté en los módulos de la propuesta se evalúa y se acuerda aparte.

## Situación de la que se parte

La comisión está reorganizando el Colegio. Los legajos están en papel y en Excel, incompletos desde 2020, y las fuentes se pueden contradecir: la carga pide conciliación, no un import ciego. El prontuario se pide una vez por año. Hay personas inscriptas que ya no están habilitadas, y no hay un control sistemático. También hay quienes ofrecen el servicio sin matrícula: el público tiene que poder distinguir a quien está matriculado.

La agenda que se quiere reemplazar está en Geblix más Google Calendar. No se sincronizan y se superponen turnos. Muchos pacientes son adultos mayores; a menudo el turno lo saca un familiar. El personal usa el celular durante la atención. La interfaz tiene que ser simple. Esa interfaz es del frontend; esta API tiene que permitir un flujo corto.

## Supuestos

- El Colegio va a entregar las planillas, informes y registros que usa hoy.
- Los datos de los matriculados los provee el Colegio.
- El envío por WhatsApp depende de las condiciones del proveedor que se contrate.
- El Colegio designa a quién valida cada etapa.
- El plan de etapas se puede ajustar después de la revisión y de las entrevistas.

## Dónde seguir

- [Cerebro](CEREBRO.md)
- [Plan de la fase 1](plan-fase-1.md) — referencia histórica
- [Arquitectura](arquitectura.md)
- [Roadmap](roadmap.md)
- [Preguntas abiertas](preguntas-abiertas.md)
