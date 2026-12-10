# Migración de datos

Notas para cuando el Colegio entregue las planillas y los registros. Al 2026-12-10 ya existe un importador CLI de legajos para la fase 1 (`src/cli/importador`), implementado sobre el `DbDriver` configurado (PGlite en desarrollo; Neon cuando corresponda). No inventa el mapeo de columnas ni elige ganadores en una contradicción: eso se resuelve antes de aplicar. Con ADR 0020 el importador resuelve el tenant por slug en control plane, lo provisiona si todavía no tiene schema activo y escribe los legajos dentro del schema `tenant_<slug_seguro>_<uuid12>` de esa institución, nunca en `public`.

Las fuentes reales no se copian al repositorio. El importador solo acepta rutas fuera del repo o dentro de `data-local/` (ignorada por git), y el reporte/consola muestran conteos, filas e ids de conflicto, no nombres, documentos ni matrículas.

## Excel y papel

Los legajos están repartidos entre planillas y papel. Faltan datos desde 2020 y las fuentes se pueden contradecir. La carga de la etapa 1 incluye esos datos, y el criterio de aceptación pide que los contradictorios se hayan revisado con el Colegio.

Procedimiento:

1. Exportar cada planilla a CSV sin mezclar fuentes. Del papel se genera un CSV aparte. Conservar fuera del repo el archivo o legajo de origen de cada fila.
2. Armar el JSON de mapeo encabezado → campo del modelo. Hay un ejemplo ficticio en `src/cli/importador/mapeo/mapeo-ejemplo.json`.
3. Correr primero en simulación. Ejemplo con rutas locales ignoradas:

   ```bash
   npm run importar -- \
     --tenant colegio-podologos-jujuy \
     --mapeo data-local/mapeo.json \
     --fuente padron-a=data-local/padron-a.csv \
     --fuente papel=data-local/papel.csv \
     --simular \
     --reporte data-local/reporte-importacion.json
   ```

4. Revisar los conflictos con el Colegio. El importador detecta contradicciones (matrícula repetida, habilitación distinta, documento presentado en una fuente y no en otra) pero no elige solo el valor «ganador».
5. Escribir el JSON de resoluciones, una por cada id de conflicto del reporte.
6. Recién después aplicar con `--aplicar --resoluciones <ruta>`. La escritura es una sola transacción; si faltan resoluciones o algo falla, no queda una carga a medias.
7. Lo que no tenga columna conocida va a `profesionales.datos`, con la clave del encabezado original, para no perderlo ni bautizarlo.

El prontuario se pide una vez por año. El año, si la planilla lo trae, entra en `documentos.anio`. La lista de piezas obligatorias la define el Colegio al cargar `tipos_documento`. Personas inscriptas que ya no pueden ejercer tienen que quedar `no_habilitado`, no borradas, para que el QR y el padrón no las muestren como habilitadas.

El CLI aplica las migraciones globales y provisiona el schema del tenant antes de importar, y corre con el driver configurado. Los CLI cargan `.env` automáticamente sin pisar variables ya exportadas; los valores reales nunca se commitean.

Si la base de desarrollo todavía tiene la línea legacy anterior a ADR 0020, no existe migración automática de esos datos a los schemas tenant. Como nunca hubo datos reales, la operación correcta es descartar la base local, reprovisionar con `npm run db:migrate` y sembrar o importar de nuevo desde las fuentes ficticias o conciliadas.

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

No se migran movimientos ni cuotas en la etapa 1. La etapa 5 pide que tesorería valide contra datos reales cargados, no contra un saldo arrastrado sin conciliar.
