# 026. Monorepo con npm workspaces

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

El diseño pide un monorepo con backend, frontend y un paquete de contratos compartido. Había que elegir la herramienta.

## Decisión

npm workspaces: `apps/backend`, `apps/frontend` y `packages/contracts`. Los contratos son esquemas Zod compilados a ESM que usan backend y frontend. Vitest en los tres paquetes; ESLint y Prettier comunes en la raíz.

## Alternativas

- Nx: potente, pero añade una capa de herramientas y configuración que aún no compensa.
- pnpm o Turborepo: ventajas de rendimiento poco relevantes con tres paquetes.

## Consecuencias

- Positivas: sin herramientas extra, solo Node y npm.
- Negativas: sin caché de tareas; si el repositorio crece, se puede migrar a Nx o Turborepo.
