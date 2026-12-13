# 002. NestJS (con Fastify) solo como capa exterior

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

Hace falta inyección de dependencias, módulos, guards y pipes sin que el núcleo dependa del framework.

## Decisión

NestJS 12 con el adaptador Fastify se usa solo en `interface`, `infrastructure` y en los `*.module.ts` de composición. Los casos de uso son clases TypeScript puras sin decoradores; NestJS los construye con `useFactory` e inyecta los adaptadores mediante tokens (`Symbol`) definidos junto a los puertos.

## Alternativas

- Express + contenedor DI manual: más código propio que mantener.
- Casos de uso con `@Injectable()`: acopla la capa de aplicación al framework.

## Consecuencias

- Positivas: se puede cambiar de framework HTTP tocando solo los bordes; la estructura recuerda a Angular.
- Negativas: la composición con factorías es algo más verbosa.
