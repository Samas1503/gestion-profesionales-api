-- Template tenant · semilla inicial configurable de la etapa 4:
-- plantilla podologia-jujuy v1 (publicada) y plantilla de consentimiento
-- podología general v1 (publicada), derivadas de la transcripción estructural
-- de la plantilla de referencia (anexo B §13).
--
-- PROVISIONAL: la definición es la primera instancia configurable y queda
-- sujeta a validación por la profesional de referencia del Colegio (PA-4B.1,
-- PA-4B.4, PA-4B.8, PA-4B.9, PA-4.12). Los textos legales del consentimiento
-- son provisionales y están marcados como tales: la institución debe cargar la
-- redacción definitiva validada antes de operación real. El valor del campo
-- procedimientos se materializa sin lateralidad fina porque su forma exacta es
-- PA-4B.10; las filas de hc_procedimientos llevan lateralidad nula.
-- json_schema queda NULL en la semilla: la definición publicada es inmutable y
-- el esquema se genera de forma determinista al validar/publicar (la congelación
-- en json_schema se materializa en la primera publicación posterior vía API).

DO $$
DECLARE
  v_tenant uuid := '{{tenant_id}}'::uuid;
  v_plantilla uuid;
  v_version uuid;
  v_seccion uuid;
  v_consentimiento uuid;
  v_cversion uuid;
BEGIN
  -- Idempotencia: si ya existe la plantilla semilla no se duplica.
  SELECT id INTO v_plantilla
  FROM {{schema}}.plantillas_hc
  WHERE tenant_id = v_tenant AND codigo = 'podologia-jujuy' AND eliminado_en IS NULL;
  IF v_plantilla IS NOT NULL THEN
    RETURN;
  END IF;

  INSERT INTO {{schema}}.plantillas_hc (tenant_id, codigo, nombre, especialidad)
  VALUES (v_tenant, 'podologia-jujuy', 'Historia clínica podológica', 'podologia')
  RETURNING id INTO v_plantilla;

  INSERT INTO {{schema}}.plantilla_hc_versiones (tenant_id, plantilla_id, numero, estado)
  VALUES (v_tenant, v_plantilla, 1, 'borrador')
  RETURNING id INTO v_version;

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'datos_filiatorios', 'Datos filiatorios', 1, 'paciente')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'fecha', 'Fecha', 'fecha', 1, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'numero_historia', 'Número de historia', 'texto_corto', 2, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'apellido_nombre', 'Apellido y nombre', 'texto_corto', 3, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'dni', 'DNI', 'texto_corto', 4, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'fecha_nacimiento', 'Fecha de nacimiento', 'fecha', 5, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'domicilio', 'Domicilio', 'texto_corto', 6, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'telefono', 'Teléfono', 'texto_corto', 7, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'peso_kg', 'Peso (kg)', 'numero', 8, false, NULL, '{"min": 1, "max": 300, "unidad": "kg"}'::jsonb, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'estatura_cm', 'Estatura (cm)', 'numero', 9, false, NULL, '{"min": 30, "max": 250, "unidad": "cm"}'::jsonb, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'ocupacion', 'Ocupación', 'texto_corto', 10, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'contacto_emergencia', 'Emergencia', 2, 'paciente')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'emergencia_nombre', 'Contacto de emergencia — nombre', 'texto_corto', 1, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'emergencia_telefono', 'Contacto de emergencia — teléfono', 'texto_corto', 2, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'emergencia_vinculo', 'Contacto de emergencia — vínculo', 'texto_corto', 3, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'motivo_consulta', 'Motivo de consulta', 3, 'motivo')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'motivo', 'Motivo de consulta', 'texto_largo', 1, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'tiempo_evolucion', 'Tiempo de evolución', 'texto_corto', 2, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'sintomas_principales', 'Síntomas principales', 'texto_largo', 3, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'antecedentes_heredofamiliares', 'Antecedentes heredofamiliares', 4, 'antecedentes')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'ant_heredofamiliares', 'Antecedentes heredofamiliares', 'opcion_multiple', 1, false, '{"catalogo": "antecedentes"}'::jsonb, '{"ambito": "familiar"}'::jsonb, false, 'hc_antecedentes');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'ant_familiar_observaciones', 'Observaciones de antecedentes familiares', 'texto_largo', 2, false, NULL, '{"anota": "observacion"}'::jsonb, false, 'hc_antecedentes');

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'antecedentes_personales', 'Antecedentes personales patológicos', 5, 'antecedentes')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'ant_personales', 'Antecedentes personales', 'opcion_multiple', 1, false, '{"catalogo": "antecedentes", "excluirCodigos": ["diabetes"]}'::jsonb, '{"ambito": "personal"}'::jsonb, false, 'hc_antecedentes');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'clasificacion_diabetes', 'Clasificación de diabetes', 'opcion_unica', 2, false, '{"catalogo": "clasificacion_diabetes"}'::jsonb, NULL, false, 'hc_antecedentes');

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'medicacion_alergias', 'Medicación habitual, alergias y heridas', 6, 'alergias_medicacion')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'medicacion_habitual', 'Medicación habitual', 'texto_largo', 1, false, NULL, NULL, false, 'hc_medicaciones');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'alergias_conocidas', 'Alergias conocidas', 'texto_largo', 2, false, NULL, NULL, false, 'hc_alergias');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'ant_heridas_ulceras_amputaciones', 'Heridas, úlceras o amputaciones', 'texto_largo', 3, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'caracteristicas_pies', 'Características generales de los pies', 7, 'examen')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'tipo_pie_longitud', 'Tipo según longitud digital', 'bilateral', 1, false, '{"catalogo": "tipos_pie_longitud"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'arco_plantar', 'Arco plantar', 'bilateral', 2, false, '{"catalogo": "arco_plantar"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'retropie', 'Retropié', 'bilateral', 3, false, '{"catalogo": "retropie"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'alteraciones_digitales', 'Alteraciones digitales', 'bilateral', 4, false, NULL, '{"subtipo": "texto_corto", "maxLargo": 200}'::jsonb, true, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'registro_lesiones', 'Registro escrito de lesiones y alteraciones', 8, 'examen')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'cara_plantar', 'Cara plantar', 'bilateral', 1, false, NULL, '{"subtipo": "texto_largo", "maxLargo": 2000}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'cara_dorsal', 'Cara dorsal', 'bilateral', 2, false, NULL, '{"subtipo": "texto_largo", "maxLargo": 2000}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'talon_y_bordes', 'Talón y bordes', 'bilateral', 3, false, NULL, '{"subtipo": "texto_largo", "maxLargo": 2000}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'dedos_espacios', 'Dedos y espacios interdigitales', 'bilateral', 4, false, NULL, '{"subtipo": "texto_largo", "maxLargo": 2000}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'unas', 'Uñas', 'bilateral', 5, false, NULL, '{"subtipo": "texto_largo", "maxLargo": 2000}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'otras_observaciones', 'Otras observaciones', 'texto_largo', 6, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'exploracion_vascular_neurologica', 'Exploración cutánea vascular y neurológica', 9, 'examen')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'coloracion', 'Coloración', 'bilateral', 1, false, NULL, '{"subtipo": "texto_corto", "maxLargo": 200}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'temperatura', 'Temperatura', 'bilateral', 2, false, NULL, '{"subtipo": "texto_corto", "maxLargo": 200}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'pulso_pedio', 'Pulso pedio', 'bilateral', 3, false, '{"catalogo": "pulso"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'pulso_tibial_posterior', 'Pulso tibial posterior', 'bilateral', 4, false, '{"catalogo": "pulso"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'llenado_capilar', 'Llenado capilar', 'bilateral', 5, false, '{"catalogo": "llenado_capilar"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'edema', 'Edema', 'bilateral', 6, false, '{"catalogo": "edema"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'sensibilidad_superficial', 'Sensibilidad superficial', 'bilateral', 7, false, '{"catalogo": "sensibilidad"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'monofilamento', 'Monofilamento', 'bilateral', 8, false, '{"catalogo": "monofilamento"}'::jsonb, '{"subtipo": "opcion_unica"}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'dolor_localizacion', 'Dolor — localización', 'bilateral', 9, false, NULL, '{"subtipo": "texto_corto", "maxLargo": 200}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'dolor_intensidad', 'Dolor — intensidad (0 a 10)', 'bilateral', 10, false, NULL, '{"subtipo": "escala", "min": 0, "max": 10}'::jsonb, true, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'piel', 'Piel', 'bilateral', 11, false, NULL, '{"subtipo": "texto_corto", "maxLargo": 200}'::jsonb, true, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'evaluacion_ungueal', 'Evaluación ungueal', 10, 'examen')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'evaluacion_ungueal', 'Evaluación ungueal', 'tabla_repetible', 1, false, NULL, '{"filasMin": 0, "filasMax": 20, "columnas": [{"codigo": "zona", "tipo": "zona_corporal", "obligatorio": true}, {"codigo": "alteraciones", "tipo": "opcion_multiple", "opciones": {"catalogo": "alteraciones_ungueales"}, "obligatorio": false}, {"codigo": "observacion", "tipo": "texto_corto", "obligatorio": false}]}'::jsonb, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'localizacion_lesiones', 'Localización detallada de lesiones', 11, 'examen')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'lesiones', 'Lesiones', 'tabla_repetible', 1, false, NULL, '{"filasMin": 0, "filasMax": 30, "columnas": [{"codigo": "lesion", "tipo": "texto_corto", "obligatorio": true}, {"codigo": "pie", "tipo": "opcion_unica", "opciones": [{"codigo": "izquierdo", "etiqueta": "Izquierdo"}, {"codigo": "derecho", "etiqueta": "Derecho"}], "obligatorio": true}, {"codigo": "zona", "tipo": "zona_corporal", "obligatorio": false}, {"codigo": "localizacion_exacta", "tipo": "texto_corto", "obligatorio": false}, {"codigo": "caracteristicas", "tipo": "texto_largo", "obligatorio": false}]}'::jsonb, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'procedimientos_realizados', 'Tratamiento inicial — procedimientos', 12, 'plan')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'procedimientos', 'Procedimientos realizados', 'opcion_multiple', 1, false, '{"catalogo": "procedimientos"}'::jsonb, NULL, true, 'hc_procedimientos');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'proximo_control', 'Próximo control', 'fecha', 2, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'descripcion_y_conducta', 'Descripción, impresión podológica e indicaciones', 13, 'plan')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'descripcion_procedimiento', 'Descripción del procedimiento', 'texto_largo', 1, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'impresion_podologica', 'Impresión podológica', 'texto_largo', 2, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'impresion_podologica_cie10', 'Impresión podológica (CIE-10)', 'cie10', 3, true, NULL, '{"multiple": true}'::jsonb, false, 'hc_diagnosticos');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'indicaciones_domiciliarias', 'Indicaciones domiciliarias', 'texto_largo', 4, false, NULL, NULL, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'derivacion', 'Derivación', 14, 'plan')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'derivacion', 'Derivación', 'opcion_multiple', 1, false, '{"catalogo": "derivaciones"}'::jsonb, NULL, false, 'hc_derivaciones');
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'derivacion_motivo', 'Motivo de la derivación', 'texto_largo', 2, false, NULL, '{"anota": "motivo"}'::jsonb, false, 'hc_derivaciones');

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'constancia_atencion', 'Constancia de atención', 15, 'firma')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'firma_paciente', 'Firma del paciente', 'firma', 1, false, NULL, '{"firmante": "paciente"}'::jsonb, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'firma_profesional', 'Firma del profesional', 'firma', 2, true, NULL, '{"firmante": "profesional"}'::jsonb, false, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'seguimiento', 'Seguimiento (evoluciones)', 16, 'evolucion')
  RETURNING id INTO v_seccion;
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'evolucion_nota', 'Evolución', 'texto_largo', 1, false, NULL, NULL, false, NULL);
  INSERT INTO {{schema}}.plantilla_hc_campos (tenant_id, seccion_id, codigo, etiqueta, tipo, orden, obligatorio, opciones, validaciones, lateralidad, nucleo_destino)
  VALUES (v_tenant, v_seccion, 'evolucion_dolor', 'Dolor — intensidad (0 a 10)', 'bilateral', 2, false, NULL, '{"subtipo": "escala", "min": 0, "max": 10}'::jsonb, true, NULL);

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'pagina_seis', '(Página 6 — sin uso declarado)', 17, 'ninguno')
  RETURNING id INTO v_seccion;

  INSERT INTO {{schema}}.plantilla_hc_secciones (tenant_id, version_id, codigo, titulo, orden, bloque_nucleo)
  VALUES (v_tenant, v_version, 'consentimiento', 'Consentimiento informado', 18, 'consentimiento')
  RETURNING id INTO v_seccion;

  INSERT INTO {{schema}}.plantilla_hc_layouts (tenant_id, version_id, nombre, definicion)
  VALUES (v_tenant, v_version, 'impresion-podologia-v1', '{"nombre": "impresion-podologia-v1", "paginas": {"1": ["datos_filiatorios", "contacto_emergencia", "motivo_consulta", "antecedentes_heredofamiliares", "antecedentes_personales", "medicacion_alergias", "caracteristicas_pies"], "2": ["registro_lesiones", "exploracion_vascular_neurologica", "evaluacion_ungueal", "localizacion_lesiones"], "3": ["procedimientos_realizados", "descripcion_y_conducta", "derivacion", "constancia_atencion"], "4": ["seguimiento"], "5": ["seguimiento"], "6": ["pagina_seis"], "7": ["consentimiento"]}, "nota": "Layout provisional derivado de la plantilla de referencia; pendiente de validación profesional."}'::jsonb);

  -- Publicación de la semilla: la única transición permitida por el trigger.
  UPDATE {{schema}}.plantilla_hc_versiones
  SET estado = 'publicada', publicada_en = now()
  WHERE tenant_id = v_tenant AND id = v_version;

  -- ------------------------------------------------------------------
  -- Consentimiento informado podología general v1 (texto PROVISIONAL).
  -- ------------------------------------------------------------------
  INSERT INTO {{schema}}.consentimiento_plantillas (tenant_id, codigo, nombre, procedimientos)
  VALUES (
    v_tenant,
    'consentimiento-podologia-general',
    'Consentimiento informado podología general',
    '["onicotomia", "fresado_ungueal", "tratamiento_conservador_onicocriptosis", "ortonixia", "deslaminacion_hiperqueratosis", "enucleacion_heloma", "curacion", "ortesis", "otro"]'::jsonb
  )
  RETURNING id INTO v_consentimiento;

  INSERT INTO {{schema}}.consentimiento_plantilla_versiones (
    tenant_id, consentimiento_plantilla_id, numero, estado, texto_legal,
    opciones_procedimiento, exige_tutor_menor
  )
  VALUES (
    v_tenant,
    v_consentimiento,
    1,
    'borrador',
    '[TEXTO PROVISIONAL — PENDIENTE DE VALIDACIÓN INSTITUCIONAL Y LEGAL]

Declaro haber recibido información clara y comprensible sobre los procedimientos podológicos propuestos, sus objetivos, beneficios esperados y posibles riesgos o molestias asociados. Tuve la oportunidad de realizar preguntas y fueron respondidas.

Autorizo la realización de los procedimientos seleccionados por el profesional tratante dentro del ámbito de su competencia profesional.

Cláusula de fotografías: Autorizo / No autorizo la toma de fotografías de los pies para incorporarlas a la historia clínica y realizar el seguimiento. Esta autorización no incluye su publicación o difusión.

Este texto es provisional: la institución debe cargar la redacción legal definitiva validada antes de la operación real.'
    ,
    '["onicotomia", "fresado_ungueal", "tratamiento_conservador_onicocriptosis", "ortonixia", "deslaminacion_hiperqueratosis", "enucleacion_heloma", "curacion", "ortesis", "otro"]'::jsonb
    ,
    true
  )
  RETURNING id INTO v_cversion;

  UPDATE {{schema}}.consentimiento_plantilla_versiones
  SET estado = 'publicada', publicada_en = now()
  WHERE tenant_id = v_tenant AND id = v_cversion;
END
$$;
