/**
 * Fronteras de la arquitectura hexagonal (RNF-01) y de los módulos.
 * Regla de dependencias: interface e infrastructure -> application -> domain.
 * @type {import('dependency-cruiser').IConfiguration}
 */
const FRAMEWORKS =
  '^(@nestjs|fastify|@fastify|drizzle-orm|pg|ioredis|nestjs-pino|pino|zod|@opentelemetry)($|/)';

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Las dependencias circulares ocultan acoplamiento.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment: 'El dominio no depende de otras capas.',
      from: { path: '/domain/' },
      to: { path: '/(application|infrastructure|interface)/' },
    },
    {
      name: 'domain-no-frameworks',
      severity: 'error',
      comment: 'El dominio no depende de NestJS, Drizzle, Zod ni ninguna librería externa.',
      from: { path: '/domain/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-peer', 'npm-optional'] },
    },
    {
      name: 'application-not-outwards',
      severity: 'error',
      comment: 'La aplicación define puertos; no conoce adaptadores ni la capa HTTP.',
      from: { path: '/application/' },
      to: { path: '/(infrastructure|interface)/' },
    },
    {
      name: 'application-no-frameworks',
      severity: 'error',
      comment: 'Los casos de uso son TypeScript puro; NestJS solo los compone.',
      from: { path: '/application/' },
      to: { path: FRAMEWORKS },
    },
    {
      name: 'no-cross-module-internals',
      severity: 'error',
      comment: 'Un módulo solo usa de otro su API pública (index.ts).',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/([^/]+)/.+',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'shared-kernel-is-shared',
      severity: 'error',
      comment: 'El shared-kernel no depende de ningún módulo de negocio.',
      from: { path: '^src/shared-kernel/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'no-test-code-in-production',
      severity: 'error',
      comment: 'Los fakes y builders de /testing/ solo se usan desde tests.',
      from: { path: '^src/', pathNot: ['\\.(int-)?spec\\.ts$', '/testing/'] },
      to: { path: '/testing/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^dist/|\\.d\\.ts$)' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
