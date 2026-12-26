-- Control plane · catálogos compartidos de la historia clínica configurable
-- (etapa 4, anexo B §9). Son contenido de referencia de plataforma, sin datos
-- personales: lectura para app_user, escritura solo por migraciones.
--
-- Traducción física ADR 0020 de la decisión pendiente del anexo B: las filas
-- base de plataforma viven en control plane como referencia de solo lectura;
-- los ajustes y los ítems propios de cada institución viven en el schema tenant
-- (catalogo_hc_ajustes_tenant, catalogo_hc_items_tenant) y la resolución del
-- catálogo se hace en la aplicación. No existen tablas mezcladas con
-- tenant_id nulo dentro del data plane.
--
-- Las etiquetas clínicas son provisionales hasta la validación profesional
-- (PA-4B.9/PA-4.12); los códigos son estables. clasificacion_diabetes es un
-- catálogo cerrado de plataforma (RN-4B.29): sus cuatro códigos son dominio
-- reservado del núcleo y ningún tenant puede ajustarlos ni reutilizarlos.

CREATE TABLE IF NOT EXISTS public.catalogos_hc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (codigo ~ '^[a-z][a-z0-9_]{2,40}$'),
  nombre text NOT NULL,
  cerrado boolean NOT NULL DEFAULT false,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.catalogo_hc_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalogo_id uuid NOT NULL REFERENCES public.catalogos_hc (id),
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9_]{2,60}$'),
  etiqueta text NOT NULL,
  orden int NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  ambito text CHECK (ambito IN ('personal','familiar','ambos')),
  UNIQUE (catalogo_id, codigo)
);

ALTER TABLE public.catalogos_hc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogos_hc FORCE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_hc_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_hc_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalogos_hc_lectura ON public.catalogos_hc;
CREATE POLICY catalogos_hc_lectura ON public.catalogos_hc
  FOR SELECT TO app_user USING (true);
DROP POLICY IF EXISTS catalogo_hc_items_lectura ON public.catalogo_hc_items;
CREATE POLICY catalogo_hc_items_lectura ON public.catalogo_hc_items
  FOR SELECT TO app_user USING (true);

GRANT SELECT ON public.catalogos_hc TO app_user;
GRANT SELECT ON public.catalogo_hc_items TO app_user;

INSERT INTO public.catalogos_hc (codigo, nombre, cerrado)
VALUES
  ('antecedentes', 'Antecedentes y condiciones', false),
  ('clasificacion_diabetes', 'Clasificación de diabetes', true),
  ('tipos_pie_longitud', 'Tipos de pie según longitud de dedos', false),
  ('arco_plantar', 'Arco plantar', false),
  ('retropie', 'Retropié', false),
  ('pulso', 'Pulso', false),
  ('llenado_capilar', 'Llenado capilar', false),
  ('edema', 'Edema', false),
  ('sensibilidad', 'Sensibilidad', false),
  ('monofilamento', 'Monofilamento', false),
  ('alteraciones_ungueales', 'Alteraciones ungueales', false),
  ('procedimientos', 'Procedimientos podológicos', false),
  ('derivaciones', 'Destinos de derivación', false)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.catalogo_hc_items (catalogo_id, codigo, etiqueta, orden, ambito)
SELECT c.id, x.codigo, x.etiqueta, x.orden, x.ambito
FROM public.catalogos_hc c
JOIN (VALUES
  ('antecedentes', 'diabetes', 'Diabetes', 10, 'ambos'),
  ('antecedentes', 'hta', 'Hipertensión arterial', 20, 'ambos'),
  ('antecedentes', 'cardiopatias', 'Cardiopatías', 30, 'ambos'),
  ('antecedentes', 'alteraciones_circulatorias', 'Alteraciones circulatorias', 40, 'ambos'),
  ('antecedentes', 'enfermedad_renal', 'Enfermedad renal', 50, 'ambos'),
  ('antecedentes', 'enfermedad_tiroidea', 'Enfermedad tiroidea', 60, 'ambos'),
  ('antecedentes', 'cancer', 'Cáncer', 70, 'ambos'),
  ('antecedentes', 'enfermedades_dermatologicas', 'Enfermedades dermatológicas', 80, 'ambos'),
  ('antecedentes', 'hallux_valgus', 'Hallux valgus', 90, 'ambos'),
  ('antecedentes', 'ulceras_amputaciones', 'Úlceras o amputaciones', 100, 'ambos'),
  ('antecedentes', 'enfermedad_respiratoria', 'Enfermedad respiratoria', 110, 'ambos'),
  ('antecedentes', 'hepatitis', 'Hepatitis', 120, 'ambos'),
  ('antecedentes', 'vih', 'VIH', 130, 'ambos'),
  ('antecedentes', 'tuberculosis', 'Tuberculosis', 140, 'ambos'),
  ('antecedentes', 'anticoagulante', 'Tratamiento anticoagulante', 150, 'personal'),
  ('antecedentes', 'quimioterapia', 'Quimioterapia', 160, 'personal'),
  ('antecedentes', 'alergias', 'Alergias', 170, 'personal'),
  ('antecedentes', 'cirugias_previas', 'Cirugías previas', 180, 'personal'),
  ('antecedentes', 'protesis', 'Prótesis', 190, 'personal'),
  ('antecedentes', 'otros', 'Otros', 200, 'ambos'),
  ('antecedentes', 'niega', 'Niega antecedentes', 210, 'ambos'),
  ('clasificacion_diabetes', 'sin_diabetes', 'Sin diabetes', 10, 'personal'),
  ('clasificacion_diabetes', 'diabetes_insulinodependiente', 'Diabetes insulinodependiente', 20, 'personal'),
  ('clasificacion_diabetes', 'diabetes_no_insulinodependiente', 'Diabetes no insulinodependiente', 30, 'personal'),
  ('clasificacion_diabetes', 'diabetes_no_informado', 'No informado', 40, 'personal'),
  ('tipos_pie_longitud', 'egipcio', 'Egipcio', 10, NULL),
  ('tipos_pie_longitud', 'romano', 'Romano', 20, NULL),
  ('tipos_pie_longitud', 'griego', 'Griego', 30, NULL),
  ('arco_plantar', 'normal', 'Normal', 10, NULL),
  ('arco_plantar', 'plano', 'Plano', 20, NULL),
  ('arco_plantar', 'cavo', 'Cavo', 30, NULL),
  ('retropie', 'neutro', 'Neutro', 10, NULL),
  ('retropie', 'valgo', 'Valgo', 20, NULL),
  ('retropie', 'varo', 'Varo', 30, NULL),
  ('pulso', 'presente', 'Presente', 10, NULL),
  ('pulso', 'disminuido', 'Disminuido', 20, NULL),
  ('pulso', 'ausente', 'Ausente', 30, NULL),
  ('llenado_capilar', 'normal', 'Normal', 10, NULL),
  ('llenado_capilar', 'retardado', 'Retardado', 20, NULL),
  ('edema', 'ausente', 'Ausente', 10, NULL),
  ('edema', 'leve', 'Leve', 20, NULL),
  ('edema', 'moderado', 'Moderado', 30, NULL),
  ('edema', 'severo', 'Severo', 40, NULL),
  ('sensibilidad', 'conservada', 'Conservada', 10, NULL),
  ('sensibilidad', 'disminuida', 'Disminuida', 20, NULL),
  ('sensibilidad', 'ausente', 'Ausente', 30, NULL),
  ('monofilamento', 'conservado', 'Conservado', 10, NULL),
  ('monofilamento', 'alterado', 'Alterado', 20, NULL),
  ('monofilamento', 'no_realizado', 'No realizado', 30, NULL),
  ('alteraciones_ungueales', 'engrosamiento', 'Engrosamiento', 10, NULL),
  ('alteraciones_ungueales', 'cambio_color', 'Cambio de color', 20, NULL),
  ('alteraciones_ungueales', 'fragilidad', 'Fragilidad', 30, NULL),
  ('alteraciones_ungueales', 'deformacion', 'Deformación', 40, NULL),
  ('alteraciones_ungueales', 'onicocriptosis', 'Onicocriptosis', 50, NULL),
  ('alteraciones_ungueales', 'desprendimiento', 'Desprendimiento', 60, NULL),
  ('alteraciones_ungueales', 'hematoma', 'Hematoma', 70, NULL),
  ('alteraciones_ungueales', 'sospecha_onicomicosis', 'Sospecha de onicomicosis', 80, NULL),
  ('procedimientos', 'antisepsia_inicial', 'Antisepsia inicial', 10, NULL),
  ('procedimientos', 'onicotomia', 'Onicotomía', 20, NULL),
  ('procedimientos', 'limpieza_surcos', 'Limpieza de surcos', 30, NULL),
  ('procedimientos', 'fresado_ungueal', 'Fresado ungueal', 40, NULL),
  ('procedimientos', 'deslaminacion_hiperqueratosis', 'Deslaminación de hiperqueratosis', 50, NULL),
  ('procedimientos', 'enucleacion_heloma', 'Enucleación de heloma', 60, NULL),
  ('procedimientos', 'tratamiento_conservador_onicocriptosis', 'Tratamiento conservador de onicocriptosis', 70, NULL),
  ('procedimientos', 'ortonixia', 'Ortonixia', 80, NULL),
  ('procedimientos', 'curacion', 'Curación', 90, NULL),
  ('procedimientos', 'descarga_proteccion', 'Descarga y protección', 100, NULL),
  ('procedimientos', 'ortesis', 'Órtesis', 110, NULL),
  ('procedimientos', 'hidratacion', 'Hidratación', 120, NULL),
  ('procedimientos', 'antisepsia_final', 'Antisepsia final', 130, NULL),
  ('procedimientos', 'educacion_recomendaciones', 'Educación y recomendaciones', 140, NULL),
  ('procedimientos', 'derivacion', 'Derivación', 150, NULL),
  ('procedimientos', 'fotografia_clinica_autorizada', 'Fotografía clínica autorizada', 160, NULL),
  ('procedimientos', 'otro', 'Otro', 170, NULL),
  ('derivaciones', 'no_requiere', 'No requiere', 10, NULL),
  ('derivaciones', 'dermatologia', 'Dermatología', 20, NULL),
  ('derivaciones', 'diabetologia', 'Diabetología', 30, NULL),
  ('derivaciones', 'cirugia_vascular', 'Cirugía vascular', 40, NULL),
  ('derivaciones', 'traumatologia', 'Traumatología', 50, NULL),
  ('derivaciones', 'clinica_medica', 'Clínica médica', 60, NULL),
  ('derivaciones', 'otra', 'Otra', 70, NULL)
) AS x(catalogo_codigo, codigo, etiqueta, orden, ambito)
  ON x.catalogo_codigo = c.codigo
ON CONFLICT (catalogo_id, codigo) DO NOTHING;
