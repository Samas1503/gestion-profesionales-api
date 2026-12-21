/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testRegex: '(\\.spec|\\.e2e-spec)\\.ts$',
  setupFiles: ['<rootDir>/test/setup-jest.ts'],
  // Los packs tenant de la etapa 2 hacen más costoso el provisionamiento PGlite
  // en memoria de cada suite; con workers paralelos 30 s no alcanzan.
  testTimeout: 120000,
};
