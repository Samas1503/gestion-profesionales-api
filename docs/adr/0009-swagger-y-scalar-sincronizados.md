# ADR 0009 — Swagger y Scalar sincronizados con el contrato

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

`docs/openapi/v1.yaml` es el contrato compartido con el frontend. Si la documentación navegable se genera del código sin una verificación, puede desviarse del contrato. También hace falta controlar la exposición de esa documentación en producción.

## Decisión

- `@nestjs/swagger` genera el documento desde decoradores.
- Swagger UI se expone en `/docs`, el JSON en `/docs/openapi.json` y Scalar en `/reference`, todos fuera de `/v1` y del versionado.
- La fuente de verdad sigue siendo `docs/openapi/v1.yaml`. El enfoque es contract-first: el YAML se edita primero y el código produce un documento equivalente.
- Un test de contrato compara el documento generado con el YAML normalizado: operaciones implementadas, `operationId`, parámetros, requestBody, respuestas, schemas y seguridad. La normalización ignora las claves `x-` del YAML salvo `x-implementado`.
- Operaciones del YAML todavía no implementadas llevan `x-implementado: false` y se excluyen hasta implementarse.
- `API_DOCS_ENABLED` controla la publicación. Por defecto es true en desarrollo/test y false en producción. En producción, si se habilita, exige basic auth configurada o la app no arranca.
- helmet aplica CSP global; `/docs` y `/reference` llevan una CSP propia. Los assets externos se fijan por versión o se sirven locales.

## Consecuencias

- Una operación implementada fuera del YAML hace fallar CI.
- Una operación del YAML sin `x-implementado: false` que no existe en el código también hace fallar CI.
- El frontend puede seguir generando tipos desde el YAML del backend.
- Se agregarán dependencias en la tarea de implementación: `@nestjs/swagger`, `@scalar/nestjs-api-reference` y `yaml` como devDependency, con revisión de cadena de suministro.

## Alternativas descartadas

- Documentación manual sin test: se desincroniza.
- Documentación pública siempre habilitada en producción: expone superficie innecesaria.
- Scalar como fuente separada: duplicaría el contrato.
