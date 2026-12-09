# Migración de datos

Notas para cuando el Colegio entregue las planillas y los registros. No hay un importador en este esqueleto y no se inventa el mapeo de columnas: las planillas todavía no están en el repositorio.

## Excel y papel

Los legajos están repartidos entre planillas y papel. Faltan datos desde 2020 y las fuentes se pueden contradecir. La carga de la etapa 1 incluye esos datos, y el criterio de aceptación pide que los contradictorios se hayan revisado con el Colegio.

Consecuencia para el procedimiento, cuando exista:

1. Traer cada fuente sin pisar a la otra. Guardar de qué archivo o legajo salió cada valor.
2. Detectar contradicciones (matrícula repetida, habilitación distinta, documento que una fuente da por presentado y otra no).
3. No elegir solos el valor "ganador". La lista de conflictos se revisa con el Colegio. El criterio de aceptación de la etapa 1 lo pide así.
4. Recién después se escribe en `profesionales`, `tipos_documento` y `documentos`.
5. Lo que no tenga columna conocida va a `profesionales.datos`, con la clave del encabezado original, para no perderlo ni bauturarlo.

El prontuario se pide una vez por año. El año, si la planilla lo trae, entra en `documentos.anio`. La lista de piezas obligatorias la define el Colegio al cargar `tipos_documento`. Personas inscriptas que ya no pueden ejercer tienen que quedar `no_habilitado`, no borradas, para que el QR y el padrón no las muestren como habilitadas.

No se copian al repositorio las planillas con datos personales. El import, cuando se escriba, corre contra el entorno del tenant y no deja volcados en git.

## Geblix

La etapa 2 reemplaza el uso de Geblix (agenda, recordatorios por WhatsApp, chatbot e historia clínica) junto con Google Calendar. Esos dos no se sincronizan hoy y por eso se superponen turnos.

No hay un export acordado ni un mapeo de pacientes, turnos o historias. Hasta que exista:

- no se promete traer el historial de turnos;
- no se promete traer la historia clínica;
- los turnos nuevos nacen en esta agenda para no seguir doble-cargando.

En la reunión se mencionó una novedad de Geblix sobre historias clínicas a partir de enero. Hay que mirarla antes de diseñar la migración de la etapa 4, para no copiar un formato que el producto de origen ya cambió. Sigue abierta.

Google Calendar, en el criterio de la etapa 2, recibe los turnos de esta agenda. No es la fuente que manda: si el calendario y la base disienten, manda `ocupaciones_agenda`.

## Qué no migrar

Credenciales viejas, si las hay en un generador offline, no se importan como token: el token del QR se emite en este sistema. El formato visual de esa credencial no está en el repo.

No se migran movimientos ni cuotas en la etapa 1. La etapa 5 pide que tesorería valide los movimientos contra datos reales cargados, no contra un saldo arrastrado sin conciliar. Los pagos de cuotas por asociado no se migran ni se cargan: son de la etapa 6, planificada.
