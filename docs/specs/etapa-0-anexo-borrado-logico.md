# Etapa 0 — Anexo de borrado lógico

Anexo transversal de [etapa 0](etapa-0-fundacion-arquitectura.md). Decisión de arquitectura en [ADR 0014](../adr/0014-borrado-logico.md). No reemplaza las reglas de cada etapa: las concilia y fija el mecanismo común.

**2026-12-10 — Nota de arquitectura.** ADR 0020 ya está implementado: las tablas operativas viven en el schema `tenant_<slug_seguro>_<uuid12>` de cada institución y el control plane en `public`. Donde este anexo diga «toda tabla de `public`», se interpreta como toda tabla de negocio y de control plane en cualquiera de los dos planos. La excepción append-only aplica a la tabla `auditoria` de cada schema tenant y a `public.auditoria_plataforma`; no existe `public.auditoria`.

## 1. Objetivo

Que ninguna operación «eliminar» de la API destruya la fila de negocio. Las filas eliminadas quedan ocultas por defecto, pueden restaurarse con autorización, no bloquean la recarga de identificadores de negocio y dejan rastro de auditoría. La tabla `public.auditoria` queda fuera: es append-only y nunca se borra ni lógica ni físicamente.

## 2. Requisito transversal nuevo

**RT-0.10 Borrado lógico.** Toda tabla de `public`, salvo `public.auditoria`, incorpora borrado lógico con la misma convención de columnas, políticas RLS, privilegios, repositorio base, auditoría y contrato. El rol `app_user` no puede ejecutar `DELETE` ni `TRUNCATE`. Los endpoints HTTP `DELETE` implementan borrado lógico; el borrado físico queda fuera de la aplicación y solo podrá ser una purga operativa futura, documentada y autorizada.

## 3. Reglas de negocio

- RN-0.B1 Columnas obligatorias en toda tabla salvo `public.auditoria`: `eliminado_en timestamptz NULL`, `eliminado_por uuid NULL`, `motivo_eliminacion text NULL`.
- RN-0.B2 Coherencia obligatoria: `eliminado_en` y `eliminado_por` son ambos nulos o ambos no nulos. `motivo_eliminacion` puede ser nulo aunque la fila esté eliminada.
- RN-0.B3 `eliminado_por` es el `user_id` autenticado que ejecutó la acción. En acciones del sistema no hay borrado: el sistema cancela, revoca, anula o marca estados de negocio. No se inventa un usuario sistema para esta columna.
- RN-0.B4 Toda consulta de la aplicación excluye eliminados por defecto. Lo aplican el repositorio base y la política RLS; no depende de acordarse un `WHERE` en cada endpoint.
- RN-0.B5 `incluirEliminados=true` no activa directamente la visibilidad. El servidor verifica el permiso, abre la transacción y recién entonces ejecuta `set_config('app.incluir_eliminados', 'true', true)`. El setting muere al terminar la transacción, incluso con pooler en modo transacción.
- RN-0.B6 `incluirEliminados` exige `eliminados.ver` además del permiso normal de lectura del recurso. La restauración exige `<recurso>.restaurar`. Sin permiso: `403 ELIMINADOS_NO_AUTORIZADOS`, aunque la fila exista.
- RN-0.B7 Roles autorizados: `administrador_institucion` puede ver y restaurar eliminados de recursos restaurables de su tenant por ser el rol de recuperación operativa. `presidencia` y `secretaria` solo en recursos que administran según la matriz: contenidos y documentación de legajo. `tesoreria`, `profesional`, `paciente`, `administrador_plataforma` y público no reciben `eliminados.ver` por esta regla transversal. La matriz de permisos detallada queda en el anexo de usuarios, roles y permisos.
- RN-0.B8 La posibilidad de restaurar no implica acceso amplio nuevo. Si la política del recurso ya impide leerlo, tampoco se puede ver ni restaurar su versión eliminada.
- RN-0.B9 Todo `DELETE` HTTP de un recurso es lógico y responde `204` sin cuerpo. Acepta un cuerpo JSON opcional `{ "motivo": "texto operativo" }` de hasta 300 caracteres. El motivo no debe contener datos clínicos, documentos, teléfonos ni información personal innecesaria.
- RN-0.B10 Toda restauración usa `POST /v1/<recurso>/{id}/restaurar` y responde `204` sin cuerpo cuando la fila queda activa. La operación es idempotente: repetirla sobre una fila ya activa no crea efectos ni auditoría nueva.
- RN-0.B11 El borrado es transaccional: fila, cascada explícita, invalidación de proyecciones y auditoría quedan en la misma transacción. Si algo falla, nada queda eliminado.
- RN-0.B12 La restauración también es transaccional y valida unicidad, dependencias y estado del padre. No reactiva automáticamente una fila si eso deja el modelo inconsistente.
- RN-0.B13 Cuando una operación elimina hijos en cascada lógica, cada hijo recibe el mismo `eliminado_en`, `eliminado_por` y, si corresponde, motivo. La auditoría del hijo indica `cascadaDe` con tipo e id del padre, sin datos personales.
- RN-0.B14 Restaurar un padre no restaura hijos independientes que ya estaban eliminados. Solo puede restaurar la cascada del mismo lote cuando comparten `eliminado_en` y `eliminado_por` y la regla del recurso lo permite.
- RN-0.B15 Las claves únicas de negocio reutilizables se implementan como índices únicos parciales `WHERE eliminado_en IS NULL`. Una fila eliminada no bloquea una matrícula, documento, código, credencial o cuota nueva.
- RN-0.B16 No se convierten a parciales claves primarias, unicidades técnicas `(tenant_id, id)` necesarias para FK compuestas, hashes de tokens de seguridad, claves de idempotencia ni ids de eventos de webhook. Esas unicidades no representan identificadores de negocio reutilizables y relajarlas sería inseguro.
- RN-0.B17 Un `DELETE` sobre una fila con dependencias activas se bloquea con `409 ELIMINACION_BLOQUEADA`, salvo que la tabla de cascadas diga explícitamente soft-cascade. La respuesta puede informar tipos y cantidades de dependencias, nunca datos personales.
- RN-0.B18 RN-1.3 sigue vigente: no hay `DELETE` de legajos/profesionales. Quien deja de ejercer pasa a `no_habilitado`. La tabla igualmente lleva las columnas por consistencia, respaldo operativo y futura depuración autorizada.
- RN-0.B19 El `DELETE` de contenidos de la etapa 3 pasa a ser lógico y auditado. Despublicar sigue siendo la acción preferida porque no pierde la referencia editorial.
- RN-0.B20 El `DELETE` de bloqueos de la etapa 2 pasa a ser lógico. Al eliminarlo, sus ocupaciones derivadas se invalidan en la misma transacción y dejan de bloquear la agenda.
- RN-0.B21 Los registros clínicos append-only —historias, entradas, fichas gráficas, afecciones y futuras evoluciones— tienen las columnas por consistencia, pero no se pueden eliminar lógicamente. Un trigger `BEFORE UPDATE` rechaza cualquier cambio de `eliminado_en`. La corrección se hace por nueva entrada, corrección o evento de anulación, conforme a la Ley 26.529.
- RN-0.B22 `movimientos` permanece append-only por RN-5.2: no tiene endpoint `DELETE` y el mismo tipo de trigger impide borrado lógico hasta cerrar PA-5.1. Las cuotas sí pueden eliminarse solo mientras estén `pendiente`; una cuota `pagada` no se elimina porque ya es evidencia administrativa.
- RN-0.B23 El soft-delete no se usa para cancelar turnos, revocar credenciales ni anular afecciones. Esos conceptos ya tienen estado de negocio y conservan su semántica.
- RN-0.B24 Las tablas técnicas (`idempotencia`, `webhook_eventos`, `acciones_turno`, `notificaciones`, `ocupaciones_agenda`) llevan columnas, pero no tienen endpoints públicos de borrado/restauración. Su ciclo de vida lo define el proceso dueño. La purga de expiradas queda fuera de la API hasta documentar retención.
- RN-0.B25 Toda eliminación y restauración audita acción `<recurso>.eliminar` o `<recurso>.restaurar`, actor, roles, tenant, recurso, timestamp, IP, user-agent, request id y resultado. `detalle` puede incluir motivo operativo, tipo de cascada y causa de conflicto, sin valores clínicos, montos, documentos ni datos personales.
- RN-0.B26 La restauración de una fila no reescribe historia: conserva `created_at`, ids, relaciones y auditoría anterior. Solo limpia `eliminado_en`, `eliminado_por` y `motivo_eliminacion`.
- RN-0.B27 Los endpoints públicos nunca aceptan `incluirEliminados` ni devuelven eliminados. Funciones `SECURITY DEFINER` de lectura pública deben filtrar explícitamente `eliminado_en IS NULL` porque su owner no queda limitado por las políticas del invocador.
- RN-0.B28 La convención tiene que correr en PGlite y en Postgres 16/18 de Neon con SQL plano: sin extensiones nuevas, sin depender de Supabase, sin `auth.uid()` y sin características no portables.
- RN-0.B29 Ninguna migración ya aplicada se edita. La conversión de constraints únicos y de triggers se hace en migraciones nuevas, ordenadas para no dejar un estado intermedio inseguro.
- RN-0.B30 La purga física futura requiere procedimiento operativo separado, doble control, alcance por retención legal y registro fuera de la aplicación. No forma parte de los endpoints ni de `app_user`.

## 4. Modelo de datos

### 4.1 Columnas y CHECK

Forma común:

```sql
eliminado_en timestamptz NULL,
eliminado_por uuid NULL,
motivo_eliminacion text NULL,
CONSTRAINT <tabla>_borrado_coherente_chk CHECK (
  (eliminado_en IS NULL AND eliminado_por IS NULL)
  OR (eliminado_en IS NOT NULL AND eliminado_por IS NOT NULL)
)
```

No se crea FK de `eliminado_por` hasta que exista la tabla estable de usuarios: la identidad hoy viene del proveedor externo y una FK apurada impediría auditoría o restauración si la cuenta cambia. La integridad semántica la aplica la API al tomar el usuario del contexto autenticado.

### 4.2 Funciones de soporte

```sql
CREATE OR REPLACE FUNCTION app.incluir_eliminados()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT lower(
    coalesce(NULLIF(pg_catalog.current_setting('app.incluir_eliminados', true), ''), 'false')
  ) IN ('true', 'on', '1')
$$;

REVOKE ALL ON FUNCTION app.incluir_eliminados() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.incluir_eliminados() TO app_user;
```

El setting no es autorización por sí mismo. Solo lo escribe el servidor dentro de la transacción después del guard de permisos.

### 4.3 Helper SQL de referencia

La migración crea un helper usado por migraciones posteriores. Es intencionalmente repetible para facilitar pruebas en PGlite, aunque cada migración sigue siendo de una sola corrida.

```sql
CREATE OR REPLACE FUNCTION app.agregar_borrado_logico(p_tabla regclass)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $func$
DECLARE
  v_esquema text;
  v_tabla text;
BEGIN
  SELECT n.nspname, c.relname
    INTO v_esquema, v_tabla
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.oid = p_tabla
    AND c.relkind IN ('r', 'p');

  IF v_esquema IS NULL THEN
    RAISE EXCEPTION 'tabla inexistente o no permanente: %', p_tabla;
  END IF;

  IF v_esquema <> 'public' THEN
    RAISE EXCEPTION 'borrado lógico solo definido para public: %', p_tabla;
  END IF;

  IF v_tabla = 'auditoria' THEN
    RAISE EXCEPTION 'auditoria es append-only y no lleva borrado lógico';
  END IF;

  EXECUTE format(
    'ALTER TABLE %s
       ADD COLUMN IF NOT EXISTS eliminado_en timestamptz NULL,
       ADD COLUMN IF NOT EXISTS eliminado_por uuid NULL,
       ADD COLUMN IF NOT EXISTS motivo_eliminacion text NULL',
    p_tabla
  );

  EXECUTE format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I', p_tabla, v_tabla || '_borrado_coherente_chk');
  EXECUTE format(
    'ALTER TABLE %s ADD CONSTRAINT %I CHECK (
       (eliminado_en IS NULL AND eliminado_por IS NULL)
       OR (eliminado_en IS NOT NULL AND eliminado_por IS NOT NULL)
     )',
    p_tabla,
    v_tabla || '_borrado_coherente_chk'
  );

  EXECUTE format('DROP POLICY IF EXISTS %I ON %s', v_tabla || '_eliminados_select', p_tabla);
  EXECUTE format(
    'CREATE POLICY %I ON %s AS RESTRICTIVE FOR SELECT TO app_user
     USING (eliminado_en IS NULL OR (SELECT app.incluir_eliminados()))',
    v_tabla || '_eliminados_select',
    p_tabla
  );

  EXECUTE format('DROP POLICY IF EXISTS %I ON %s', v_tabla || '_eliminados_update', p_tabla);
  EXECUTE format(
    'CREATE POLICY %I ON %s AS RESTRICTIVE FOR UPDATE TO app_user
     USING (eliminado_en IS NULL OR (SELECT app.incluir_eliminados()))
     WITH CHECK (true)',
    v_tabla || '_eliminados_update',
    p_tabla
  );

  EXECUTE format('REVOKE DELETE, TRUNCATE ON %s FROM app_user', p_tabla);
END;
$func$;

REVOKE ALL ON FUNCTION app.agregar_borrado_logico(regclass) FROM PUBLIC, anon, authenticated, app_user;
```

Notas obligatorias:

- `WITH CHECK (true)` no desactiva el aislamiento: las políticas de tenant y de rol siguen aplicando. Evita que Postgres use la condición de visibilidad como CHECK posterior, porque entonces el propio UPDATE de borrado quedaría rechazado al pasar a `eliminado_en NOT NULL`.
- El helper no se otorga a `app_user`: es una herramienta de migraciones. La aplicación nunca agrega columnas ni políticas en runtime.
- En tablas sin `tenant_id` (catálogos globales) se aplican las mismas columnas y restricciones, además de sus reglas de solo lectura.

### 4.4 Ejemplo aplicado a `contenidos`

```sql
SELECT app.agregar_borrado_logico('public.contenidos'::regclass);
```

Resultado esperado:

```sql
\d public.contenidos
-- eliminado_en        timestamptz
-- eliminado_por       uuid
-- motivo_eliminacion  text
-- CHECK contenidos_borrado_coherente_chk
-- POLICY contenidos_eliminados_select RESTRICTIVE FOR SELECT
-- POLICY contenidos_eliminados_update RESTRICTIVE FOR UPDATE
```

Y los privilegios efectivos de `app_user` no incluyen `DELETE` ni `TRUNCATE`.

### 4.5 Repositorio base de la aplicación

El módulo común de persistencia implementa esta convención:

1. Todo `find` agrega `eliminado_en IS NULL` salvo modo explícito `conEliminados`.
2. El modo `conEliminados` no es un parámetro público del repositorio HTTP: lo activa un caso de uso después del guard de autorización y dentro de una transacción que fija `app.incluir_eliminados`.
3. `eliminarLogicamente` ejecuta un `UPDATE` acotado por tenant, id y `eliminado_en IS NULL`, con `eliminado_en = now()`, `eliminado_por` del contexto y motivo validado.
4. `restaurar` exige modo `conEliminados`, valida dependencias y unicidad, y limpia las tres columnas.
5. Los métodos devuelven `noEncontrado`, `bloqueado` o `conflictoRestauracion` al service; ninguna SQLSTATE se filtra como 500 esperado.
6. Los DTOs de entrada nunca permiten escribir `eliminadoEn`, `eliminadoPor` ni `motivoEliminacion` directamente.

### 4.6 Trigger para registros append-only

SQL de referencia, aplicado a `historias_clinicas`, `entradas_historia`, `fichas_graficas`, `afecciones_eventos`, futuras evoluciones clínicas y `movimientos`:

```sql
CREATE OR REPLACE FUNCTION app.rechazar_borrado_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.eliminado_en IS DISTINCT FROM OLD.eliminado_en THEN
    RAISE EXCEPTION 'registro append-only: borrado lógico no permitido';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app.rechazar_borrado_append_only() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.rechazar_borrado_append_only() TO app_user;

CREATE TRIGGER entradas_historia_no_borrado
  BEFORE UPDATE OF eliminado_en ON public.entradas_historia
  FOR EACH ROW EXECUTE FUNCTION app.rechazar_borrado_append_only();
```

La migración repite el trigger en cada tabla append-only. No sustituye los `REVOKE UPDATE/DELETE` ya pedidos por las etapas 4 y 5: agrega defensa contra una escritura indebida o un rol mal configurado.

## 5. Índices únicos parciales

Las claves primarias y las unicidades técnicas `(tenant_id, id)` se conservan completas. La tabla siguiente cubre las claves de negocio ya especificadas. Al crear una tabla nueva, la misma regla se evalúa en su revisión de migración.

| Tabla                  | Clave de negocio                                                                                | Índice parcial requerido                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `tenants`              | `slug`                                                                                          | `UNIQUE (slug) WHERE eliminado_en IS NULL`                                                                                   |
| `membresias`           | `(tenant_id, user_id, rol)` mientras exista esa forma; luego la unicidad equivalente de vínculo | parcial por `eliminado_en IS NULL`                                                                                           |
| `profesionales`        | matrícula por tenant                                                                            | `UNIQUE (tenant_id, matricula) WHERE eliminado_en IS NULL`                                                                   |
| `tipos_documento`      | código por tenant                                                                               | `UNIQUE (tenant_id, codigo) WHERE eliminado_en IS NULL`                                                                      |
| `documentos`           | un presentado por profesional/tipo/año                                                          | `UNIQUE (tenant_id, profesional_id, tipo_documento_id, coalesce(anio,0)) WHERE estado='presentado' AND eliminado_en IS NULL` |
| `credenciales`         | una vigente por profesional                                                                     | `UNIQUE (tenant_id, profesional_id) WHERE revocada_en IS NULL AND eliminado_en IS NULL`                                      |
| `pacientes`            | documento por tenant                                                                            | `UNIQUE (tenant_id, documento_tipo, documento_numero) WHERE eliminado_en IS NULL`                                            |
| `historias_clinicas`   | una por paciente/profesional                                                                    | `UNIQUE (tenant_id, paciente_id, profesional_id) WHERE eliminado_en IS NULL`                                                 |
| `cuotas`               | una por profesional/período                                                                     | `UNIQUE (tenant_id, profesional_id, periodo) WHERE eliminado_en IS NULL`                                                     |
| `catalogo_versiones`   | `(sistema, edicion)`                                                                            | parcial por `eliminado_en IS NULL`                                                                                           |
| `catalogo_versiones`   | una activa por sistema                                                                          | `UNIQUE (sistema) WHERE activa AND eliminado_en IS NULL`                                                                     |
| `catalogo_codigos`     | `(version_id, codigo)`                                                                          | parcial por `eliminado_en IS NULL`                                                                                           |
| `catalogo_zonas`       | `codigo`                                                                                        | `UNIQUE (codigo) WHERE eliminado_en IS NULL`                                                                                 |
| `formaciones` (futura) | código o evidencia única por legajo, si se define                                               | parcial por `eliminado_en IS NULL`                                                                                           |

Constraints de solape que también deben ignorar eliminados:

| Tabla                | Constraint                                       | Cambio                                                     |
| -------------------- | ------------------------------------------------ | ---------------------------------------------------------- |
| `horarios`           | exclusión de franjas del mismo profesional y día | agregar predicado `WHERE eliminado_en IS NULL`             |
| `ocupaciones_agenda` | exclusión `ocupaciones_sin_superposicion`        | agregar predicado `WHERE vigente AND eliminado_en IS NULL` |

Excepciones que quedan totales por seguridad o funcionamiento: `credenciales.token_verificacion`, `acciones_turno.token_hash`, `idempotencia (tenant_id, clave)`, `webhook_eventos (tenant_id, proveedor, evento_id)`, `afecciones_eventos.seq`, claves primarias y claves compuestas usadas como destino de FK. La razón es que reutilizarlas no representa una recarga legítima, sino un replay, colisión de seguridad o ruptura referencial.

## 6. Cascadas y bloqueos por entidad

«Sin cascada» significa que no hay hijos de negocio afectados. «Bloqueo» usa `409 ELIMINACION_BLOQUEADA`. Los endpoints nuevos indicados acá tienen que incorporarse a la spec y contrato de su etapa cuando se implementen.

| Entidad etapa 0–5                       | Endpoint DELETE                                     | Cascada o bloqueo                                                                                                | Justificación                                                                                                        |
| --------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `tenants`                               | No                                                  | No aplica en etapas 0–5; una baja de tenant requiere proceso de plataforma separado                              | Es la raíz de RLS, facturación, auditoría y custodia; ocultarlo no es una operación de tenant                        |
| `usuarios`                              | No                                                  | Eliminar membresías no elimina la cuenta                                                                         | La identidad puede pertenecer a varios tenants y pertenece al proveedor de Auth                                      |
| `membresias` / `usuario_institucion`    | No directo en etapa 0                               | Si una futura baja lógica del vínculo existe, soft-cascade a `usuario_rol` del mismo lote                        | La operación de negocio actual es validar, rechazar o suspender la membresía; no desaparecer la identidad del tenant |
| `usuario_rol`                           | Sí, por retiro de rol                               | Sin cascada                                                                                                      | Retirar un rol es borrado lógico de esa asignación, con efecto inmediato y sin eliminar la membresía                 |
| `profesionales` (legajos)               | No                                                  | No aplica; bloqueado por diseño                                                                                  | RN-1.3: dejar de ejercer es `no_habilitado`, no borrado                                                              |
| `documentos`                            | Sí                                                  | Sin cascada; bloqueo si una regla futura lo marca como evidencia obligatoria de una resolución                   | Permite corregir una carga administrativa errónea sin perder trazabilidad                                            |
| `tipos_documento`                       | Sí                                                  | Bloqueo si existen documentos activos del tipo; no soft-cascade                                                  | No se pueden ocultar piezas del legajo solo porque el catálogo fue eliminado                                         |
| `credenciales`                          | No                                                  | No aplica; revocación con `revocada_en`                                                                          | La credencial es evidencia de emisión/verificación; revocar ya tiene semántica de negocio                            |
| `formaciones` (futura)                  | Sí, si la etapa que la crea la define como editable | Bloqueo si otra entidad la referencia; sin cascada en caso contrario                                             | Son piezas del legajo, pero todavía no existe tabla ni regla cerrada                                                 |
| `contenidos`                            | Sí                                                  | Sin cascada                                                                                                      | Ya existe `DELETE`; pasa a lógico y auditado, preferir despublicar                                                   |
| `horarios`                              | No individual                                       | El reemplazo total por `PUT /v1/agenda/horarios` marca eliminadas las franjas omitidas                           | La colección vigente se edita como conjunto; no se expone restauración individual porque no representa agenda actual |
| `bloqueos`                              | Sí                                                  | Invalidación derivada de `ocupaciones_agenda`; restauración valida hueco                                         | Eliminar un bloqueo debe liberar agenda sin perder el motivo original                                                |
| `turnos`                                | No                                                  | No aplica; se cancelan                                                                                           | El turno es hecho asistencial y de auditoría; cancelado es terminal                                                  |
| `pacientes`                             | Sí, solo administración autorizada                  | Bloqueo si existe cualquier turno o historia, aun cancelada; sin cascada                                         | Un alta duplicada sin uso puede ocultarse; una persona con atención queda bajo conservación clínica                  |
| `historias_clinicas`                    | No                                                  | Trigger rechaza marcar `eliminado_en`                                                                            | Inalterabilidad y conservación mínima de la Ley 26.529                                                               |
| `entradas_historia`                     | No                                                  | Trigger rechaza marcar `eliminado_en`                                                                            | La corrección es una nueva entrada con `corrige_entrada_id`                                                          |
| `fichas_graficas`                       | No                                                  | Trigger rechaza marcar `eliminado_en`                                                                            | Son parte del asiento clínico original                                                                               |
| `afecciones_eventos`                    | No                                                  | Trigger rechaza marcar `eliminado_en`; corrección por evento `anulada`                                           | Linaje clínico append-only                                                                                           |
| evoluciones futuras de historia clínica | No                                                  | Trigger equivalente                                                                                              | Misma regla clínica append-only                                                                                      |
| `movimientos`                           | No                                                  | Trigger rechaza marcar `eliminado_en`                                                                            | Libro económico append-only hasta cerrar corrección formal                                                           |
| `cuotas`                                | Sí, solo si `pendiente`                             | Bloqueo si está `pagada` o si una futura relación con movimiento existe                                          | Una obligación cargada por error puede ocultarse; una cobrada es evidencia                                           |
| `notificaciones`                        | No                                                  | No aplica; se cancelan o recalculan con el turno                                                                 | Son efectos operativos, no recurso independiente                                                                     |
| `ocupaciones_agenda`                    | No                                                  | Invalidación derivada del turno/bloqueo dueño con `vigente=false`; no usa las columnas de borrado para ese ciclo | Proyección anti-solape conservada para trazabilidad; no se edita por API                                             |
| `acciones_turno`                        | No                                                  | Vencen o se marcan usadas                                                                                        | El hash no puede reutilizarse ni ocultarse por API                                                                   |
| `webhook_eventos`                       | No                                                  | Retención técnica futura                                                                                         | Evidencia de idempotencia de proveedor                                                                               |
| `idempotencia`                          | No                                                  | Expira semánticamente; purga fuera de la API                                                                     | Reproducir respuestas exige conservar la ventana de idempotencia                                                     |
| catálogos globales CIE/zonas            | No                                                  | Sin borrado por API                                                                                              | Son referencia versionada de registros ya emitidos                                                                   |
| `auditoria`                             | No                                                  | Excepción absoluta, sin columnas de borrado                                                                      | Append-only; nunca se borra ni lógica ni físicamente                                                                 |

### Ocupaciones de agenda

`ocupaciones_agenda` no se borra físicamente al cancelar/reprogramar o al eliminar un bloqueo. Como es una proyección derivada y la invalidez puede originarla el sistema sin un usuario autenticado, no usa `eliminado_en` para ese ciclo: la migración agrega `vigente boolean NOT NULL DEFAULT true`, el trigger o servicio de proyección marca `vigente = false` en la misma transacción e inserta una nueva ocupación vigente cuando corresponde. Las columnas de borrado igualmente existen por la convención transversal, pero quedan reservadas a una depuración administrativa futura. La exclusión anti-solape usa predicado parcial `WHERE vigente AND eliminado_en IS NULL`. Así se conserva la proyección sin renunciar a la garantía de agenda ni violar el CHECK de coherencia cuando no hay actor humano. Los triggers actuales que ejecutan `DELETE` deben migrarse a este diseño antes de revocar el privilegio. La migración otorga solo `GRANT UPDATE (vigente) ON public.ocupaciones_agenda TO app_user`, sin UPDATE amplio: la proyección se puede invalidar, pero no reescribir sus intervalos ni su dueño.

## 7. Endpoints y errores

### 7.1 Contrato transversal

Query opcional en listados y detalles autenticados de recursos restaurables:

| Parámetro           | Tipo    | Regla                                                       |
| ------------------- | ------- | ----------------------------------------------------------- |
| `incluirEliminados` | boolean | default `false`; solo `true` habilita el chequeo de permiso |

Body opcional de eliminación:

```json
{
  "motivo": "carga duplicada"
}
```

Responses:

| Operación              | Éxito | Cuerpo      |
| ---------------------- | ----- | ----------- |
| `DELETE` lógico        | 204   | vacío       |
| `POST …/restaurar`     | 204   | vacío       |
| listado con eliminados | 200   | `Pagina<T>` |
| detalle con eliminados | 200   | recurso     |

### 7.2 Rutas concretas

| Recurso            | DELETE                                         | Restaurar                                              | Quién elimina                                                   | Quién ve/restaura eliminados                       |
| ------------------ | ---------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- | -------------------------------------------------- |
| Contenidos         | `DELETE /v1/contenidos/{contenidoId}`          | `POST /v1/contenidos/{contenidoId}/restaurar`          | presidencia, secretaria                                         | administrador_institucion, presidencia, secretaria |
| Bloqueos           | `DELETE /v1/agenda/bloqueos/{bloqueoId}`       | `POST /v1/agenda/bloqueos/{bloqueoId}/restaurar`       | profesional propio                                              | administrador_institucion                          |
| Documentos         | `DELETE /v1/documentos/{documentoId}`          | `POST /v1/documentos/{documentoId}/restaurar`          | presidencia, secretaria, tesoreria                              | administrador_institucion, presidencia, secretaria |
| Tipos de documento | `DELETE /v1/tipos-documento/{tipoDocumentoId}` | `POST /v1/tipos-documento/{tipoDocumentoId}/restaurar` | presidencia, secretaria                                         | administrador_institucion, presidencia, secretaria |
| Pacientes sin uso  | `DELETE /v1/pacientes/{pacienteId}`            | `POST /v1/pacientes/{pacienteId}/restaurar`            | administrador_institucion                                       | administrador_institucion                          |
| Cuotas pendientes  | `DELETE /v1/finanzas/cuotas/{cuotaId}`         | `POST /v1/finanzas/cuotas/{cuotaId}/restaurar`         | tesoreria                                                       | administrador_institucion                          |
| Roles de usuario   | `DELETE /v1/usuarios/{usuarioId}/roles/{rol}`  | `POST /v1/usuarios/{usuarioId}/roles/{rol}/restaurar`  | administrador_institucion o secretaria según conjunto asignable | administrador_institucion                          |

La tabla de roles usa este criterio: eliminar es una operación del rol que administra el recurso; ver y restaurar eliminados es una capacidad más sensible y queda concentrada en administración institucional, salvo contenidos y legajo documental donde presidencia/secretaria ya son responsables operativos. La separación es deliberada: un profesional puede retirar un bloqueo propio y tesorería puede corregir una cuota pendiente, pero la recuperación de una fila invisible exige una segunda capacidad institucional y auditada. Así se evita que un error o un abuso de un solo rol operativo pase desapercibido. `administrador_plataforma` no recibe acceso a datos eliminados de un tenant por esta regla: su rol es de plataforma, no de respaldo operativo institucional.

### 7.3 Errores problem+json

Todos usan `application/problem+json` y el formato `Problema` de etapa 0.

| Código                      | Status | Cuándo                                                                                     |
| --------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| `SOLICITUD_INVALIDA`        | 400    | `incluirEliminados` mal formado, motivo demasiado largo o cuerpo inválido                  |
| `NO_AUTENTICADO`            | 401    | falta o falla Bearer                                                                       |
| `SIN_PERMISO`               | 403    | no puede eliminar o restaurar ese recurso                                                  |
| `ELIMINADOS_NO_AUTORIZADOS` | 403    | usa `incluirEliminados=true` sin `eliminados.ver` o sin lectura del recurso                |
| `NO_ENCONTRADO`             | 404    | recurso inexistente, de otro tenant o eliminado sin permiso para verlo                     |
| `ELIMINACION_BLOQUEADA`     | 409    | dependencias activas o regla de estado impide eliminar                                     |
| `RESTAURACION_CONFLICTO`    | 409    | una clave única activa, padre eliminado o dependencia impide restaurar                     |
| `INTERVALO_OCUPADO`         | 409    | restaurar un bloqueo ocuparía un intervalo ya ocupado; código específico de agenda         |
| `REGLA_DE_NEGOCIO`          | 422    | motivo inválido por contenido prohibido u otra validación de dominio sin código específico |
| `DEMASIADAS_SOLICITUDES`    | 429    | throttler superado                                                                         |

Ejemplo ficticio de bloqueo:

```json
{
  "type": "about:blank",
  "title": "No se puede eliminar",
  "status": 409,
  "code": "ELIMINACION_BLOQUEADA",
  "detail": "El tipo de documento tiene documentos activos asociados.",
  "instance": "/v1/tipos-documento/00000000-0000-4000-8000-000000000000",
  "dependencias": [{ "tipo": "documentos", "cantidad": 2 }]
}
```

## 8. UX esperada a nivel contrato

- En respuestas para usuarios con `eliminados.ver`, los recursos eliminados incluyen `eliminadoEn` y, si existe, `motivoEliminacion`. No se expone `eliminadoPor` salvo que exista una proyección segura de usuario definida por el anexo de roles.
- El frontend puede mostrar un estado «Eliminado», ordenar o filtrar como prefiera y ofrecer «Restaurar» solo cuando el permiso `<recurso>.restaurar` exista en la sesión.
- Antes de eliminar, la interfaz debe explicar que la fila dejará de verse y que podrá restaurarla un rol autorizado. La confirmación no promete restauración garantizada porque puede fallar por conflictos posteriores.
- El motivo es opcional y se presenta como texto operativo breve. No se piden datos de personas ni detalles clínicos.
- Los listados normales no cambian para usuarios sin permiso: no ven filtros ni acciones de eliminados.
- Si la restauración falla por conflicto, el frontend muestra el `detail` y la causa codificada sin exponer identificadores de terceros.

## 9. Seguridad y privacidad

| Amenaza                                        | Mitigación concreta                                                | Test                                       |
| ---------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| Endpoint olvida filtrar eliminados             | RLS restrictive + repositorio base                                 | `test/rls/borrado-logico.rls-spec.ts`      |
| Cliente activa `incluirEliminados` sin permiso | guard antes de `set_config`; setting local transaccional           | `test/e2e/incluir-eliminados.e2e-spec.ts`  |
| Persistencia del setting por pooler            | `set_config(..., true)` y verificación en transacciones siguientes | `test/integration/borrado-pool.spec.ts`    |
| Borrado físico accidental                      | `REVOKE DELETE, TRUNCATE` y smoke con `app_user`                   | `scripts/db-smoke.sh`                      |
| Reutilización insegura de tokens               | unicidad total de hashes/tokens de seguridad                       | test de índices                            |
| Restauración que pisa una recarga válida       | índices parciales + traducción a `409 RESTAURACION_CONFLICTO`      | `test/e2e/restaurar-conflicto.e2e-spec.ts` |
| Datos personales en motivo/auditoría           | límite, validación, auditoría minimizada y prohibición documental  | `test/unit/auditoria-borrado.spec.ts`      |
| Público ve eliminados por función DEFINER      | filtro explícito en funciones públicas y tests de contrato         | `test/contract/publico.contract.spec.ts`   |
| Soft-delete de historia clínica                | trigger de rechazo + revocaciones append-only                      | `test/rls/historia-append-only.spec.ts`    |
| Cascada parcial por error                      | misma transacción y rollback completo                              | `test/integration/cascada-logica.spec.ts`  |

La autenticación, IP, hash encadenado y columnas ampliadas de auditoría se definen en el anexo de auditoría. Este anexo solo fija acciones y minimización específicas del borrado.

## 10. Estrategia de tests

Mínimos e2e/integración por convención, con datos ficticios (`Ana Ejemplo`, matrícula `MP-0000`, documento `00000000`):

1. Crear contenido, eliminarlo y verificar que desaparece del listado autenticado y público.
2. Restaurarlo y verificar que vuelve al listado y al detalle.
3. Ejecutar `DELETE FROM public.contenidos` como `app_user` en una prueba de base: debe fallar por privilegio.
4. Ejecutar `TRUNCATE public.contenidos` como `app_user`: debe fallar por privilegio.
5. Eliminar un tipo de documento y volver a crear otro con el mismo código: el índice parcial lo permite.
6. Restaurar el tipo anterior mientras el código sigue ocupado: `409 RESTAURACION_CONFLICTO`.
7. Pedir listado con `incluirEliminados=true` sin permiso: `403 ELIMINADOS_NO_AUTORIZADOS`.
8. Pedir con permiso: incluye activos y eliminados; al terminar la request, una transacción nueva vuelve a ocultarlos.
9. Verificar auditoría de `<recurso>.eliminar` y `<recurso>.restaurar`: actor, timestamp, IP, request id y motivo operativo; sin contenido del recurso.
10. Eliminar un bloqueo: su hueco queda disponible; restaurarlo cuando el hueco volvió a ocuparse produce `409 INTERVALO_OCUPADO`.
11. Intentar marcar `eliminado_en` en una entrada de historia por SQL como `app_user`: el trigger lo rechaza.
12. Comprobar que `public.auditoria` no tiene columnas de borrado ni políticas de eliminación.
13. Repetir la migración en PGlite: helper, CHECK, políticas y revocaciones existen.
14. Comprobar que retirar un rol oculta esa asignación sin eliminar la membresía y que restaurarla la devuelve.
15. Comprobar que una función pública DEFINER (`padron_publico` o verificación) no devuelve datos de una fila eliminada.

## 11. Estados

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Eliminado: DELETE autorizado, UPDATE lógico y auditoría
  Eliminado --> Activo: restaurar autorizado, valida unicidad y dependencias
  Activo --> Activo: edición normal o corrección append-only
  Eliminado --> Eliminado: oculto por defecto, visible solo con permiso transaccional
  Eliminado --> PurgaFutura: procedimiento legal externo fuera de app_user
  PurgaFutura --> [*]
```

En registros clínicos y movimientos append-only no existe la transición `Activo → Eliminado`: el trigger la rechaza. Su corrección es otro asiento, no un cambio de visibilidad.

## 12. Riesgos y mitigaciones

| Riesgo                                       | Impacto                                     | Mitigación                                                              |
| -------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------- |
| Activar `app.incluir_eliminados` sin control | exposición de datos                         | guard de permiso, setting local y test e2e                              |
| Confundir borrado con cancelación/revocación | pérdida de semántica de negocio             | RN-0.B23 y revisión de contrato                                         |
| Índice único olvidado                        | no se puede recrear un identificador válido | tabla de índices y test de migración                                    |
| Restauración sobre datos incompatibles       | duplicados o agenda inválida                | `409` explícito y transacción                                           |
| Cascadas ambiguas                            | hijos ocultos sin trazabilidad              | tabla por entidad, misma transacción y auditoría por hijo               |
| Costo de revisar todas las FKs               | implementación lenta                        | priorizar bloqueo sobre cascada salvo casos claros                      |
| Crecimiento de filas eliminadas/técnicas     | tamaño y ruido                              | purga legal futura documentada, índices y retención                     |
| Divergencia con matriz de permisos           | 403 o accesos incorrectos                   | anexo de roles debe incorporar `eliminados.ver` y `<recurso>.restaurar` |
| Triggers de agenda incompatibles con REVOKE  | error al cancelar/reprogramar               | migrarlos a invalidación lógica antes de aplicar la revocación          |
| Motivo con datos personales                  | exposición secundaria en auditoría          | validación, guía de UX y minimización                                   |

## 13. Preguntas abiertas

| ID      | Pregunta                                                                                                 | Por qué importa                                           |
| ------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| PA-0.B1 | ¿Cuál es la retención legal y operativa por tipo de recurso antes de una purga física?                   | Define el procedimiento futuro fuera de la aplicación     |
| PA-0.B2 | ¿`presidencia` puede ver eliminados de cuotas en solo lectura institucional o queda solo administración? | Equilibra control institucional y minimización financiera |
| PA-0.B3 | ¿Se necesita un identificador de lote de cascada además del par timestamp/actor?                         | Facilitaría restaurar cascadas grandes sin ambigüedad     |
| PA-0.B4 | ¿El alta duplicada de pacientes se resuelve con fusión además de borrado lógico?                         | Borrar no consolida turnos o historias futuras            |
| PA-0.B5 | ¿Las formaciones del legajo serán documentos tipificados o una tabla propia?                             | Define su cascada y endpoints finales                     |
| PA-0.B6 | ¿Qué instancia autoriza una purga física y con qué doble control?                                        | La purga no puede depender solo de una persona operadora  |

## 14. Desglose de tareas

| ID      | Tarea                                                                                            | Criterio de aceptación                                                                  |
| ------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| T-0.B1  | Migración con `app.incluir_eliminados()` y `app.agregar_borrado_logico(regclass)`                | Corre en Postgres 16/18 y PGlite; helper no ejecutable por `app_user`                   |
| T-0.B2  | Aplicar helper a todas las tablas existentes salvo `auditoria`                                   | Columnas, CHECK, políticas y revocaciones presentes                                     |
| T-0.B3  | Convertir claves únicas de negocio a índices parciales                                           | Recrear matrícula/documento/código eliminado permitido; restauración conflictiva da 409 |
| T-0.B4  | Migrar exclusión y triggers de agenda a invalidación de proyección                               | Cancelar/reprogramar funciona sin `DELETE` de `app_user`; solape sigue rechazado        |
| T-0.B5  | Agregar triggers anti-borrado en registros clínicos y movimientos                                | Marcar `eliminado_en` falla; correcciones append-only siguen funcionando                |
| T-0.B6  | Implementar repositorio base y modo transaccional `conEliminados`                                | Ningún repositorio manual repite el filtro salvo excepción documentada                  |
| T-0.B7  | Implementar DELETE lógico genérico y auditoría                                                   | 204, columnas correctas, auditoría completa y minimizada                                |
| T-0.B8  | Implementar restauración genérica                                                                | 204 idempotente, valida permiso, unicidad y dependencias                                |
| T-0.B9  | Agregar `incluirEliminados` al contrato de recursos restaurables                                 | OpenAPI y tests de contrato sincronizados                                               |
| T-0.B10 | Adaptar contenidos y bloqueos                                                                    | Endpoints existentes pasan a borrado lógico y pruebas de agenda/publicación             |
| T-0.B11 | Incorporar endpoints nuevos decididos en documentos, tipos, pacientes, cuotas y roles de usuario | Specs de etapa, contrato y matriz alineados antes del código                            |
| T-0.B12 | Agregar tests e2e/RLS listados en la sección 10                                                  | Fallan sin política o permiso y pasan con la implementación                             |
| T-0.B13 | Documentar runbook futuro de purga fuera de la app                                               | Sin endpoint ni permiso de `app_user`; doble control y retención definidos              |
