# Preguntas abiertas

Salen de la reunión y de la propuesta. No se resolvieron en este repositorio. Si una sesión necesita una respuesta para avanzar, se anota acá en vez de elegirla en el código.

## Entrega y proyecto

- Alcance de la primera entrega. Quien usa el sistema pidió tener todas las funciones desde el inicio, turnos incluidos. La propuesta recomienda empezar por legajos y QR, y sumar la agenda en la segunda entrega. Hay que acordarlo.
- Plazo. Se mencionó el 10 de enero como fecha de referencia para arrancar el año con los legajos actualizados. Hay que confirmar si es viable.
- Titularidad del sistema y de este repositorio. La licencia quedó `UNLICENSED` hasta que eso se defina.
- Alojamiento, dominio y CORS. El frontend Next.js es un deploy distinto.
- Quién, del lado del Colegio, valida cada etapa.
- Cantidad de matriculados. La propuesta habla de cerca de 30. El número final lo confirma el Colegio.
- Quién crea tenants en la plataforma. Hoy es una operación con el rol de migración. No hay rol de administrador de plataforma.

## Sitio y portal

- Si el sitio sigue en Google Sites o si el portal público es el de este sistema.
- Si la etapa 3 incluye inscripción a cursos o solo difusión. El criterio pide que un matriculado de otra provincia pueda conocer las capacitaciones. No hay tabla de inscripciones.

## Roles

- Qué información ve la comisión directiva.
- Qué información ve el matriculado, además de presentar su documentación y de su agenda e historia.
- Si presidencia y secretaría se tratan como un mismo permiso o se separan en la práctica.
- Si tesorería emite credenciales, publica contenidos o configura la agenda.
- Si una misma persona puede tener más de un rol en el tenant. La base hoy lo permite.
- Si secretaría carga turnos en nombre de un paciente y qué ve un paciente que tenga cuenta.
- Si alguien además del profesional tiene acceso de auditoría a la historia clínica. Hoy la RLS dice que no.

## Legajos

- Campos del legajo más allá de nombre, matrícula y habilitación. Van a salir de las planillas.
- Lista de documentos del prontuario y cuáles son obligatorios.
- Formato visual de la credencial. Existe un generador offline que no está en este repositorio.

## Turnos

- Recordatorios. El criterio de aceptación dice el día anterior. La referencia muestra 24 h y 2 h, con Confirmo y Reprogramar. ¿Qué entra en la aceptación?
- Google Calendar. El criterio dice que los turnos se reflejan en el calendario configurado. En la reunión se habló de una conexión opcional.
- Diferencia entre Nuevo y Reservado.
- Si hay prestaciones con duración distinta o un solo tipo de atención.
- Guion del chatbot.
- Cuántos reintentos y con qué demora cuando falla un envío.
- Si Reprogramar ofrece horarios en el chat o vuelve a la pantalla de reserva.
- Si la agenda de la etapa 2 es la del consultorio que hoy usa Geblix, la de todos los matriculados, o las dos. La propuesta deja abierto el uso en los consultorios de los matriculados y la forma de incorporación.
- En qué momento se piden teléfono y foto del paciente.

## Historia clínica

- Catálogo de zonas de la ficha gráfica.
- Si la historia es de un profesional o se comparte entre profesionales del tenant. El schema y la RLS usan la primera lectura.
- Novedad de Geblix sobre historias clínicas mencionada para enero. Hay que investigarla antes de migrar.

## Economía

- Qué cuotas, fondos y gastos se controlan, y de qué manera.
- Formato del período de la cuota.
- Si un movimiento se corrige con otro asiento o se edita. `app_user` hoy no puede editar ni borrar movimientos.
- Si el profesional ve el estado de su propia cuota.

## Migración

- Cómo se exporta Geblix (turnos, pacientes, historias). No hay mapeo.
- Encabezados reales de las planillas del Colegio.
