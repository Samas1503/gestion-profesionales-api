# ADR 0024 — Quejas y sugerencias visibles solo para directivos

Estado: aceptada

Fecha: 2026-12-14

## Contexto

En la reunión del 2026-12-13 el Colegio pidió una pestaña de quejas y sugerencias **visible solo para directivos**: presidencia y quienes la comisión directiva defina. Ver [resumen de la reunión](../referencias/reunion-2026-12-13.md), requerimiento 1.

Hay tres decisiones implicadas: quién lee y gestiona las quejas, quién puede enviarlas y si el envío puede ser anónimo. Sin una decisión explícita, lo natural sería abrir la lectura a todo el personal administrativo o convertirla en un buzón público con publicación, dos caminos que contradecirían lo pedido: el contenido puede incluir cuestionamientos a la gestión o a matriculados y la comisión quiere tratarlo internamente antes que exponerlo.

El rol `comision` fue eliminado el 2026-12-09, así que «directivos» no es un rol del sistema: se expresa con la matriz de permisos sobre los roles existentes.

## Decisión

1. **La lectura y la gestión son solo para directivos.** `sugerencia.leer` y `sugerencia.gestionar` quedan en **Sí** para presidencia y en **A definir** para secretaría, tesorería y administrador_institucion: la comisión directiva decide qué otros roles acceden (PA-3.15) y la matriz se actualiza con esa decisión, sin excepciones de código por fuera de la matriz.
2. **El envío inicial es de profesionales matriculados con cuenta** (`sugerencia.registrar`, profesional **Sí**). Si pacientes o el público general pueden enviar —y con qué canal— lo define la comisión (PA-3.16); hasta entonces, denegado por defecto.
3. **Nunca hay exposición pública.** Las quejas y sugerencias no se publican en el portal, no tienen lectura pública ni agregados públicos, y ninguna ruta `/v1/publico/` las devuelve. No es un muro de comentarios: es un canal interno de gestión.
4. **El sistema siempre registra al autor.** No existe el anonimato para el sistema: toda queja o sugerencia guarda el profesional que la envió, por auditoría, por la Ley 25.326 (el titular del dato y la trazabilidad de su tratamiento) y para poder responder. Lo que la comisión puede decidir es la **visualización**: si en la vista de directivos el nombre del autor se muestra o se oculta, se resuelve en la capa de presentación (mapper), nunca borrando ni omitiendo el registro del autor en la fila.
5. **Las lecturas se auditan** igual que las lecturas de datos personales: cada consulta deja su evento, porque el contenido es interno y potencialmente sensible para la gestión.

## Consecuencias

- Mientras la comisión no defina PA-3.15, solo presidencia ve y gestiona quejas; las celdas «A definir» se cargan como denegadas, como manda la convención de la matriz.
- El profesional que envía no tiene lectura por la matriz vigente (`sugerencia.leer` profesional **No**): el canal funciona como buzón de entrada y la respuesta se comunica por los canales institucionales. Si la comisión quiere que el autor vea el estado o la respuesta de las suyas, hay que cambiar la matriz (alcance Propio) en una decisión posterior.
- No se necesita moderación de contenido público ni flujo de publicación, porque no existe superficie pública.
- El diseño de datos soporta las dos salidas de PA-3.16 (envío anónimo admitido o no) sin cambiar el modelo: la fila siempre identifica al autor y la ocultación, si la hubiera, es de presentación.
- Especificación completa en el [anexo de quejas y sugerencias](../specs/etapa-3-anexo-quejas-y-sugerencias.md).

## Alternativas descartadas

- **Buzón público sin cuenta.** Contradice la decisión de la reunión y abre una superficie de spam y difamación sin identificación mínima. Si la comisión habilita envío de pacientes o público en PA-3.16, será con las mitigaciones de abuso que se especifiquen entonces.
- **Lectura para todo el personal administrativo por defecto.** La reunión limitó la visibilidad a directivos; abrirla «mientras tanto» expondría contenido sensible de la gestión a roles no autorizados y luego habría que revertirlo.
- **Anonimato real (sin guardar el autor).** Inviable y contradictorio con la Ley 25.326 y la auditoría: el sistema no podría responder, trazar ni proteger el dato. Además el envío es autenticado, así que el anonimato técnico no existe; solo cabe ocultar la visualización.
- **Usar contenidos o un tipo nuevo de contenido del portal.** Los contenidos son publicables y de lectura pública por diseño; mezclar los dos dominios rompería la minimización del portal.
