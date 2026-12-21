export const TENANT_DEMO_ID = '10000000-0000-4000-8000-000000000001';
export const TENANT_DEMO_B_ID = '10000000-0000-4000-8000-000000000002';
export const TENANT_DEMO_SLUG = 'colegio-podologos-jujuy';
export const TENANT_DEMO_B_SLUG = 'colegio-demo-b';
export const USUARIOS_DEV = {
  presidencia: '20000000-0000-4000-8000-000000000001',
  secretaria: '20000000-0000-4000-8000-000000000002',
  tesoreria: '20000000-0000-4000-8000-000000000003',
  profesional: '20000000-0000-4000-8000-000000000005',
  'profesional-sin-legajo': '20000000-0000-4000-8000-000000000006',
  paciente: '20000000-0000-4000-8000-000000000007',
  'multi-tenant': '20000000-0000-4000-8000-000000000008',
  'secretaria-b': '20000000-0000-4000-8000-000000000009',
  'administrador-institucion': '20000000-0000-4000-8000-000000000010',
  'presidencia-b': '20000000-0000-4000-8000-000000000011',
  'tesoreria-b': '20000000-0000-4000-8000-000000000012',
  'administrador-institucion-b': '20000000-0000-4000-8000-000000000013',
  'profesional-b': '20000000-0000-4000-8000-000000000014',
  'paciente-b': '20000000-0000-4000-8000-000000000015',
  'pendiente-validacion': '20000000-0000-4000-8000-000000000016',
  'administrador-plataforma': '20000000-0000-4000-8000-000000000017',
} as const;
export type ClaveUsuarioDev = keyof typeof USUARIOS_DEV;
