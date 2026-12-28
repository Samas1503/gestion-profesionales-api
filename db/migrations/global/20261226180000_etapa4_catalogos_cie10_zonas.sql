-- Control plane · catálogos de referencia clínicos de la etapa 4 (anexo A).
--
-- Son datos de referencia globales, sin información personal ni clínica:
--   - catalogo_versiones: ediciones del catálogo de códigos (una activa por sistema)
--   - catalogo_codigos: subconjunto podológico verificado contra la CIE-10 OMS 2019
--   - catalogo_zonas: zonas anatómicas estables del pie y la mano
--   - catalogo_codigo_zonas_usuales: compatibilidad código ↔ tipo de zona (advertencia RN-4A.8)
--
-- RLS habilitada y forzada con SELECT para app_user; la escritura queda
-- reservada al rol de migraciones. Nada a anon ni authenticated.
-- La semilla se embebe en esta migración: los títulos en inglés son los oficiales
-- de la OMS verificados según el anexo A §7; titulo_es queda NULL hasta validar la
-- edición DEIS/OPS (RN-4A.14). archivo_sha256 es el hash del payload sembrado
-- (integridad de la semilla embebida), no del ClaML original.

CREATE TABLE IF NOT EXISTS public.catalogo_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sistema text NOT NULL CHECK (sistema IN ('CIE-10')),
  edicion text NOT NULL,
  fuente_url text NOT NULL,
  archivo_sha256 text NOT NULL,
  atribucion text NOT NULL,
  activa boolean NOT NULL DEFAULT false,
  cargada_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sistema, edicion)
);

CREATE UNIQUE INDEX IF NOT EXISTS catalogo_versiones_activa
  ON public.catalogo_versiones (sistema) WHERE activa;

CREATE TABLE IF NOT EXISTS public.catalogo_codigos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.catalogo_versiones (id),
  codigo text NOT NULL CHECK (codigo ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,2})?$'),
  titulo_oms text NOT NULL,
  titulo_es text,
  titulo_es_verificado boolean NOT NULL DEFAULT false,
  grupo text NOT NULL CHECK (grupo IN ('micotica','viral','infeccion_local','ungueal','hiperqueratosis',
    'deformidad','dolor_osteoarticular','neuropatica_diabetica','ulcera','vascular','dermatologica',
    'traumatica','lesion_pigmentada','otra')),
  asignable boolean NOT NULL DEFAULT true,
  nota_oms text,
  cie11_codigo text,
  snomed_ct_id text,
  UNIQUE (version_id, codigo)
);
CREATE INDEX IF NOT EXISTS catalogo_codigos_grupo ON public.catalogo_codigos (version_id, grupo);
CREATE INDEX IF NOT EXISTS catalogo_codigos_codigo ON public.catalogo_codigos (codigo);

CREATE TABLE IF NOT EXISTS public.catalogo_zonas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z0-9-]{3,40}$'),
  region text NOT NULL CHECK (region IN ('pie','mano')),
  vista text NOT NULL CHECK (vista IN ('dorsal','plantar','palmar','ambas')),
  tipo text NOT NULL CHECK (tipo IN ('una','dedo','espacio','antepie','mediopie','retropie','palma','dorso','muneca')),
  nombre_es text NOT NULL,
  orden int NOT NULL,
  activa boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.catalogo_codigo_zonas_usuales (
  codigo_id uuid NOT NULL REFERENCES public.catalogo_codigos (id),
  tipo_zona text NOT NULL,
  PRIMARY KEY (codigo_id, tipo_zona)
);

ALTER TABLE public.catalogo_versiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_versiones FORCE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_codigos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_codigos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_zonas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_zonas FORCE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_codigo_zonas_usuales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogo_codigo_zonas_usuales FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalogo_versiones_lectura ON public.catalogo_versiones;
CREATE POLICY catalogo_versiones_lectura ON public.catalogo_versiones
  FOR SELECT TO app_user USING (true);
DROP POLICY IF EXISTS catalogo_codigos_lectura ON public.catalogo_codigos;
CREATE POLICY catalogo_codigos_lectura ON public.catalogo_codigos
  FOR SELECT TO app_user USING (true);
DROP POLICY IF EXISTS catalogo_zonas_lectura ON public.catalogo_zonas;
CREATE POLICY catalogo_zonas_lectura ON public.catalogo_zonas
  FOR SELECT TO app_user USING (true);
DROP POLICY IF EXISTS catalogo_czu_lectura ON public.catalogo_codigo_zonas_usuales;
CREATE POLICY catalogo_czu_lectura ON public.catalogo_codigo_zonas_usuales
  FOR SELECT TO app_user USING (true);

GRANT SELECT ON public.catalogo_versiones TO app_user;
GRANT SELECT ON public.catalogo_codigos TO app_user;
GRANT SELECT ON public.catalogo_zonas TO app_user;
GRANT SELECT ON public.catalogo_codigo_zonas_usuales TO app_user;

-- ---------------------------------------------------------------------------
-- Semilla: versión OMS 2019 (ClaML en) activa + subconjunto podológico.
-- Idempotente por UNIQUE(sistema, edicion) / UNIQUE(version_id, codigo).
-- ---------------------------------------------------------------------------

INSERT INTO public.catalogo_versiones (sistema, edicion, fuente_url, archivo_sha256, atribucion, activa)
VALUES (
  'CIE-10',
  'OMS 2019 (ClaML en)',
  'https://icdcdn.who.int/icd10/claml/icd102019en.zip',
  'd421b7bdd3c208ce9ff97c3c32a8b9b08cbfc7b1118b110a84cceeec2fd55c10',
  'International Statistical Classification of Diseases and Related Health Problems, 10th Revision (ICD-10), World Health Organization, 2019 edition.',
  true
)
ON CONFLICT (sistema, edicion) DO NOTHING;

INSERT INTO public.catalogo_codigos (version_id, codigo, titulo_oms, grupo, asignable, nota_oms)
SELECT v.id, x.codigo, x.titulo, x.grupo, x.asignable, x.nota
FROM public.catalogo_versiones v
JOIN (VALUES
  ('B35.1', 'Tinea unguium', 'micotica', true, 'Onicomicosis por dermatofito'),
  ('B35.3', 'Tinea pedis', 'micotica', true, NULL),
  ('B35.9', 'Dermatophytosis, unspecified', 'micotica', true, NULL),
  ('B37.2', 'Candidiasis of skin and nail', 'micotica', true, 'Incluye onychia y paronychia por Candida'),
  ('B07', 'Viral warts', 'viral', true, 'Incluye verruga simple y vulgar (verruga plantar)'),
  ('L03.0', 'Cellulitis of finger and toe', 'infeccion_local', true, 'Incluye infeccion de la una, onychia, paronychia, perionychia'),
  ('L02.4', 'Cutaneous abscess, furuncle and carbuncle of limb', 'infeccion_local', true, NULL),
  ('L08.9', 'Local infection of skin and subcutaneous tissue, unspecified', 'infeccion_local', true, NULL),
  ('L60.0', 'Ingrowing nail', 'ungueal', true, NULL),
  ('L60.1', 'Onycholysis', 'ungueal', true, NULL),
  ('L60.2', 'Onychogryphosis', 'ungueal', true, NULL),
  ('L60.3', 'Nail dystrophy', 'ungueal', true, NULL),
  ('L60.8', 'Other nail disorders', 'ungueal', true, NULL),
  ('L60.9', 'Nail disorder, unspecified', 'ungueal', true, NULL),
  ('L84', 'Corns and callosities', 'hiperqueratosis', true, 'Incluye callus y clavus (callo, callosidad)'),
  ('L85.1', 'Acquired keratosis [keratoderma] palmaris et plantaris', 'hiperqueratosis', true, NULL),
  ('M20.1', 'Hallux valgus (acquired)', 'deformidad', true, 'Incluye bunion (juanete)'),
  ('M20.2', 'Hallux rigidus', 'deformidad', true, NULL),
  ('M20.4', 'Other hammer toe(s) (acquired)', 'deformidad', true, 'Dedo en martillo'),
  ('M20.5', 'Other deformities of toe(s) (acquired)', 'deformidad', true, NULL),
  ('M21.4', 'Flat foot [pes planus] (acquired)', 'deformidad', true, 'Excluye pie plano congenito (Q66.5)'),
  ('M21.6', 'Other acquired deformities of ankle and foot', 'deformidad', true, NULL),
  ('Q66.7', 'Pes cavus', 'deformidad', true, 'Pie cavo'),
  ('M72.2', 'Plantar fascial fibromatosis', 'dolor_osteoarticular', true, 'Incluye plantar fasciitis (fascitis plantar)'),
  ('M77.3', 'Calcaneal spur', 'dolor_osteoarticular', true, 'Espolon calcaneo'),
  ('M77.4', 'Metatarsalgia', 'dolor_osteoarticular', true, 'Excluye metatarsalgia de Morton (G57.6)'),
  ('M25.5', 'Pain in joint', 'dolor_osteoarticular', true, NULL),
  ('M79.6', 'Pain in limb', 'dolor_osteoarticular', true, NULL),
  ('M10.9', 'Gout, unspecified', 'dolor_osteoarticular', true, NULL),
  ('E10', 'Type 1 diabetes mellitus', 'neuropatica_diabetica', false, 'Categoria padre: el cuarto caracter es obligatorio'),
  ('E11', 'Type 2 diabetes mellitus', 'neuropatica_diabetica', false, 'Categoria padre: el cuarto caracter es obligatorio'),
  ('E12', 'Malnutrition-related diabetes mellitus', 'neuropatica_diabetica', false, 'Categoria padre: el cuarto caracter es obligatorio'),
  ('E13', 'Other specified diabetes mellitus', 'neuropatica_diabetica', false, 'Categoria padre: el cuarto caracter es obligatorio'),
  ('E14', 'Unspecified diabetes mellitus', 'neuropatica_diabetica', false, 'Categoria padre: el cuarto caracter es obligatorio'),
  ('E11.4', 'Type 2 diabetes mellitus, with neurological complications', 'neuropatica_diabetica', true, 'Pie diabetico neuropatico'),
  ('E11.5', 'Type 2 diabetes mellitus, with peripheral circulatory complications', 'neuropatica_diabetica', true, 'Incluye ulcera y gangrena diabeticas'),
  ('E11.6', 'Type 2 diabetes mellitus, with other specified complications', 'neuropatica_diabetica', true, 'Incluye artropatia neuropatica diabetica (M14.6)'),
  ('E10.4', 'Type 1 diabetes mellitus, with neurological complications', 'neuropatica_diabetica', true, NULL),
  ('E10.5', 'Type 1 diabetes mellitus, with peripheral circulatory complications', 'neuropatica_diabetica', true, NULL),
  ('E10.6', 'Type 1 diabetes mellitus, with other specified complications', 'neuropatica_diabetica', true, NULL),
  ('G57.6', 'Lesion of plantar nerve', 'neuropatica_diabetica', true, 'Incluye metatarsalgia de Morton'),
  ('M14.6', 'Neuropathic arthropathy', 'neuropatica_diabetica', true, 'Incluye Charcot no sifilitico y artropatia neuropatica diabetica'),
  ('L97', 'Ulcer of lower limb, not elsewhere classified', 'ulcera', true, 'Excluye ulcera por presion (L89) y varicosa (I83.0, I83.2)'),
  ('L98.4', 'Chronic ulcer of skin, not elsewhere classified', 'ulcera', true, NULL),
  ('L89', 'Decubitus ulcer and pressure area', 'ulcera', false, 'Categoria padre: usar el estadio'),
  ('L89.0', 'Stage I decubitus ulcer and pressure area', 'ulcera', true, NULL),
  ('L89.1', 'Stage II decubitus ulcer and pressure area', 'ulcera', true, NULL),
  ('L89.2', 'Stage III decubitus ulcer and pressure area', 'ulcera', true, NULL),
  ('L89.3', 'Stage IV decubitus ulcer and pressure area', 'ulcera', true, NULL),
  ('L89.9', 'Decubitus ulcer and pressure area, unspecified', 'ulcera', true, NULL),
  ('I83.0', 'Varicose veins of lower extremities with ulcer', 'vascular', true, NULL),
  ('I87.2', 'Venous insufficiency (chronic)(peripheral)', 'vascular', true, NULL),
  ('I70.2', 'Atherosclerosis of arteries of extremities', 'vascular', true, NULL),
  ('I73.9', 'Peripheral vascular disease, unspecified', 'vascular', true, NULL),
  ('I89.0', 'Lymphoedema, not elsewhere classified', 'vascular', true, NULL),
  ('R60.0', 'Localized oedema', 'vascular', true, NULL),
  ('L30.9', 'Dermatitis, unspecified', 'dermatologica', true, NULL),
  ('L24.9', 'Irritant contact dermatitis, unspecified cause', 'dermatologica', true, NULL),
  ('L40.9', 'Psoriasis, unspecified', 'dermatologica', true, NULL),
  ('L85.3', 'Xerosis cutis', 'dermatologica', true, NULL),
  ('R61.0', 'Localized hyperhidrosis', 'dermatologica', true, NULL),
  ('L75.0', 'Bromhidrosis', 'dermatologica', true, NULL),
  ('S90.1', 'Contusion of toe(s) without damage to nail', 'traumatica', true, NULL),
  ('S90.2', 'Contusion of toe(s) with damage to nail', 'traumatica', true, NULL),
  ('S91.1', 'Open wound of toe(s) without damage to nail', 'traumatica', true, NULL),
  ('S91.3', 'Open wound of other parts of foot', 'traumatica', true, NULL),
  ('D22.7', 'Melanocytic naevi of lower limb, including hip', 'lesion_pigmentada', true, NULL),
  ('D23.7', 'Other benign neoplasm: Skin of lower limb, including hip', 'lesion_pigmentada', true, NULL),
  ('C43.7', 'Malignant melanoma of lower limb, including hip', 'lesion_pigmentada', true, NULL),
  ('C44.7', 'Other malignant neoplasm of skin: Skin of lower limb, including hip', 'lesion_pigmentada', true, NULL),
  ('D48.5', 'Neoplasm of uncertain or unknown behaviour: Skin', 'lesion_pigmentada', true, NULL)) AS x(codigo, titulo, grupo, asignable, nota) ON true
WHERE v.sistema = 'CIE-10' AND v.edicion = 'OMS 2019 (ClaML en)'
ON CONFLICT (version_id, codigo) DO NOTHING;

-- Compatibilidad código ↔ tipo de zona (advertencia no bloqueante, RN-4A.8):
-- las afecciones ungueales habituales se esperan en zonas de tipo una.
INSERT INTO public.catalogo_codigo_zonas_usuales (codigo_id, tipo_zona)
SELECT cc.id, 'una'
FROM public.catalogo_codigos cc
JOIN public.catalogo_versiones v ON v.id = cc.version_id
WHERE v.sistema = 'CIE-10' AND v.edicion = 'OMS 2019 (ClaML en)'
  AND (cc.codigo LIKE 'L60%' OR cc.codigo IN ('B35.1','B37.2'))
ON CONFLICT DO NOTHING;

-- Semilla de zonas anatómicas estables (pie y mano; mismo catálogo para
-- izquierdo y derecho: la lateralidad es del registro, no de la zona).
INSERT INTO public.catalogo_zonas (codigo, region, vista, tipo, nombre_es, orden)
VALUES
  ('PIE-UNA-1', 'pie', 'dorsal', 'una', 'Uña del dedo 1', 1),
  ('PIE-UNA-2', 'pie', 'dorsal', 'una', 'Uña del dedo 2', 2),
  ('PIE-UNA-3', 'pie', 'dorsal', 'una', 'Uña del dedo 3', 3),
  ('PIE-UNA-4', 'pie', 'dorsal', 'una', 'Uña del dedo 4', 4),
  ('PIE-UNA-5', 'pie', 'dorsal', 'una', 'Uña del dedo 5', 5),
  ('PIE-DEDO-1', 'pie', 'ambas', 'dedo', 'Dedo 1', 11),
  ('PIE-DEDO-2', 'pie', 'ambas', 'dedo', 'Dedo 2', 12),
  ('PIE-DEDO-3', 'pie', 'ambas', 'dedo', 'Dedo 3', 13),
  ('PIE-DEDO-4', 'pie', 'ambas', 'dedo', 'Dedo 4', 14),
  ('PIE-DEDO-5', 'pie', 'ambas', 'dedo', 'Dedo 5', 15),
  ('PIE-ESPACIO-1', 'pie', 'ambas', 'espacio', 'Espacio interdigital 1', 21),
  ('PIE-ESPACIO-2', 'pie', 'ambas', 'espacio', 'Espacio interdigital 2', 22),
  ('PIE-ESPACIO-3', 'pie', 'ambas', 'espacio', 'Espacio interdigital 3', 23),
  ('PIE-ESPACIO-4', 'pie', 'ambas', 'espacio', 'Espacio interdigital 4', 24),
  ('PIE-CABEZA-MT-1', 'pie', 'plantar', 'antepie', 'Cabeza del metatarsiano 1', 31),
  ('PIE-CABEZA-MT-2', 'pie', 'plantar', 'antepie', 'Cabeza del metatarsiano 2', 32),
  ('PIE-CABEZA-MT-3', 'pie', 'plantar', 'antepie', 'Cabeza del metatarsiano 3', 33),
  ('PIE-CABEZA-MT-4', 'pie', 'plantar', 'antepie', 'Cabeza del metatarsiano 4', 34),
  ('PIE-CABEZA-MT-5', 'pie', 'plantar', 'antepie', 'Cabeza del metatarsiano 5', 35),
  ('PIE-ANTEPIE-DORSAL', 'pie', 'dorsal', 'antepie', 'Antepié dorsal', 36),
  ('PIE-ARCO', 'pie', 'plantar', 'mediopie', 'Arco plantar', 40),
  ('PIE-BORDE-MEDIAL', 'pie', 'plantar', 'mediopie', 'Borde medial del pie', 41),
  ('PIE-BORDE-LATERAL', 'pie', 'plantar', 'mediopie', 'Borde lateral del pie', 42),
  ('PIE-MEDIOPIE-DORSAL', 'pie', 'dorsal', 'mediopie', 'Mediopié dorsal', 43),
  ('PIE-TALON', 'pie', 'plantar', 'retropie', 'Talón', 50),
  ('PIE-RETROPIE-DORSAL', 'pie', 'dorsal', 'retropie', 'Retropié y tobillo', 51),
  ('MANO-UNA-1', 'mano', 'dorsal', 'una', 'Uña del dedo 1 de la mano', 61),
  ('MANO-UNA-2', 'mano', 'dorsal', 'una', 'Uña del dedo 2 de la mano', 62),
  ('MANO-UNA-3', 'mano', 'dorsal', 'una', 'Uña del dedo 3 de la mano', 63),
  ('MANO-UNA-4', 'mano', 'dorsal', 'una', 'Uña del dedo 4 de la mano', 64),
  ('MANO-UNA-5', 'mano', 'dorsal', 'una', 'Uña del dedo 5 de la mano', 65),
  ('MANO-DEDO-1', 'mano', 'ambas', 'dedo', 'Dedo 1 de la mano', 71),
  ('MANO-DEDO-2', 'mano', 'ambas', 'dedo', 'Dedo 2 de la mano', 72),
  ('MANO-DEDO-3', 'mano', 'ambas', 'dedo', 'Dedo 3 de la mano', 73),
  ('MANO-DEDO-4', 'mano', 'ambas', 'dedo', 'Dedo 4 de la mano', 74),
  ('MANO-DEDO-5', 'mano', 'ambas', 'dedo', 'Dedo 5 de la mano', 75),
  ('MANO-ESPACIO-1', 'mano', 'ambas', 'espacio', 'Espacio interdigital 1 de la mano', 81),
  ('MANO-ESPACIO-2', 'mano', 'ambas', 'espacio', 'Espacio interdigital 2 de la mano', 82),
  ('MANO-ESPACIO-3', 'mano', 'ambas', 'espacio', 'Espacio interdigital 3 de la mano', 83),
  ('MANO-ESPACIO-4', 'mano', 'ambas', 'espacio', 'Espacio interdigital 4 de la mano', 84),
  ('MANO-PALMA', 'mano', 'palmar', 'palma', 'Palma de la mano', 90),
  ('MANO-DORSO', 'mano', 'dorsal', 'dorso', 'Dorso de la mano', 91),
  ('MANO-MUNECA', 'mano', 'ambas', 'muneca', 'Muñeca', 92)
ON CONFLICT (codigo) DO NOTHING;
