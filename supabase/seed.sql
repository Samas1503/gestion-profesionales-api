-- Datos de desarrollo. No representa a un colegio real ni incluye personas.
INSERT INTO public.tenants (slug, nombre, tipo, zona_horaria)
VALUES ('dev', 'Tenant de desarrollo', 'colegio', 'UTC')
ON CONFLICT (slug) DO NOTHING;
