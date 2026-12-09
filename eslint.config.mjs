import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Reglas de arquitectura en capas (RN-0.1 a RN-0.5, ADR 0007).
  // En flat config el último bloque que coincide reemplaza la regla completa,
  // así que cada bloque de capa repite las prohibiciones que le aplican.
  {
    // Todo src/: PGlite solo se importa en los drivers de base de datos.
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@electric-sql/pglite',
              message:
                'PGlite solo puede importarse dentro de src/database/drivers/ (RN-0.14, ADR 0007).',
            },
          ],
        },
      ],
    },
  },
  {
    // Controller: solo HTTP (RN-0.2). Sin repositories, database/ ni drivers de SQL.
    files: ['src/modules/**/controllers/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@electric-sql/pglite',
              message:
                'Un controller no puede importar PGlite: el acceso a datos es solo del repository (RN-0.2).',
            },
            {
              name: 'pg',
              message:
                'Un controller no puede importar pg: el acceso a datos es solo del repository (RN-0.2).',
            },
            {
              name: 'kysely',
              message:
                'Un controller no puede importar kysely: el SQL es solo del repository (RN-0.2).',
            },
          ],
          patterns: [
            {
              group: ['**/repositories/**', '**/repositories'],
              message:
                'Un controller no puede importar repositories: recibe un DTO validado y llama al service (RN-0.2).',
            },
            {
              group: ['**/database/**', '**/database'],
              message:
                'Un controller no puede importar src/database: las transacciones las abre el service (RN-0.2).',
            },
          ],
        },
      ],
    },
  },
  {
    // Service: casos de uso y reglas (RN-0.3). Sin HTTP, sin express, sin SQL crudo.
    files: ['src/modules/**/services/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@nestjs/common',
              importNames: [
                'HttpException',
                'BadRequestException',
                'NotFoundException',
                'ForbiddenException',
                'UnauthorizedException',
                'ConflictException',
              ],
              message:
                'Un service no lanza HttpException ni subclases: lanza ErrorDeDominio y el filtro HTTP la traduce (RN-0.3).',
            },
            {
              name: 'express',
              message:
                'Un service no puede importar express: es independiente del transporte HTTP (RN-0.3).',
            },
            {
              name: '@electric-sql/pglite',
              message:
                'Un service no puede importar PGlite: recibe trx y delega el SQL en repositories (RN-0.3).',
            },
            {
              name: 'pg',
              message:
                'Un service no puede importar pg: recibe trx y delega el SQL en repositories (RN-0.3).',
            },
            {
              name: 'kysely',
              message:
                'Un service no puede importar kysely: recibe trx y delega el SQL en repositories (RN-0.3).',
            },
          ],
          patterns: [
            {
              group: ['**/controllers/**', '**/controllers'],
              message:
                'Un service no puede importar controllers: la dependencia va del controller hacia el service (RN-0.3).',
            },
          ],
        },
      ],
    },
  },
  {
    // Repository: única capa con SQL (RN-0.4). No depende de las capas superiores.
    files: ['src/modules/**/repositories/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@electric-sql/pglite',
              message:
                'PGlite solo puede importarse dentro de src/database/drivers/ (RN-0.14, ADR 0007).',
            },
          ],
          patterns: [
            {
              group: ['**/controllers/**', '**/controllers'],
              message:
                'Un repository no puede importar controllers: la dependencia va hacia abajo en las capas (RN-0.4).',
            },
            {
              group: ['**/services/**', '**/services'],
              message:
                'Un repository no puede importar services: la dependencia va del service hacia el repository (RN-0.4).',
            },
          ],
        },
      ],
    },
  },
  {
    // Excepción única: los drivers de base de datos sí importan PGlite.
    files: ['src/database/drivers/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
);
