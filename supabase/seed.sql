-- Datos mínimos de desarrollo para CI. No representa a un colegio real ni incluye personas.
-- El seed completo de desarrollo local es src/cli/seed.ts (npm run db:seed):
-- dos tenants ficticios, usuarios dev, legajos, documentos, credenciales,
-- formación y contenidos, todo ficticio e idempotente.
-- Sin constraint de slug (es un índice único parcial desde el borrado lógico):
-- se usa ON CONFLICT DO NOTHING sin objetivo.
INSERT INTO public.tenants (id, slug, nombre, tipo, zona_horaria, configuracion)
VALUES (
  '10000000-0000-4000-8000-0000000000ee',
  'dev',
  'Tenant de desarrollo',
  'colegio',
  'UTC',
  '{"credencial":{"urlVerificacionBase":"http://localhost:3000/verificar"}}'::jsonb
)
ON CONFLICT DO NOTHING;
