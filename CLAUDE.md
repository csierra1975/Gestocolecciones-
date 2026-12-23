# Gestocolecciones

App web para gestionar colecciones (primer tipo: videojuegos), con comunidad. Monorepo con npm workspaces:

- `apps/backend`: Node.js LTS + TypeScript strict, NestJS (Fastify), arquitectura hexagonal, PostgreSQL con Drizzle.
- `apps/frontend`: Angular zoneless con signals, PrimeNG, NgRx Signal Store, Transloco.
- `packages/contracts`: esquemas Zod compartidos.

Diseño completo: [documento de diseño](https://claude.ai/artifact/6DsUTr6A75boDoL3Qg4eF7). Decisiones: `docs/adr/`. Roadmap: `docs/roadmap.md`. Sistema visual: `DESIGN.md`.

## Skills obligatorias

- Cualquier cambio en `apps/backend` (o en `packages/contracts` que afecte al backend): usa la skill **backend** (`.claude/skills/backend/SKILL.md`).
- Cualquier cambio en `apps/frontend`: usa la skill **frontend** (`.claude/skills/frontend/SKILL.md`).
- Si un cambio toca ambos, aplica las dos.

## Forma de trabajar

- Cada tarea en su propia rama y con su propio pull request. El PR incluye `Closes #N` del issue que resuelve.
- No hagas push a `main` directamente.
- Antes de abrir el PR, pasan: `npm run lint`, `npm run typecheck`, `npm test` y `npm run format:check`.
- Decisión de arquitectura nueva = ADR nuevo en `docs/adr/`.
- Idioma: código e identificadores en inglés; commits, documentación, ADRs y textos de PR en español. Los textos de la interfaz van siempre por claves de traducción.

## Comandos

| Qué                                | Comando (desde la raíz)                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Lint (ESLint + dependency-cruiser) | `npm run lint`                                                                                          |
| Tipos                              | `npm run typecheck`                                                                                     |
| Tests                              | `npm test` (unitarios y e2e) / `npm run test:int` (PostgreSQL real, Docker) / `npm run test:cov` (todo) |
| Formato                            | `npm run format:check`                                                                                  |
| Build                              | `npm run build`                                                                                         |
| E2E backend                        | `npm run test:e2e -w @gestocolecciones/backend`                                                         |
| E2E navegador (Playwright)         | `npm run e2e` (necesita `npm run infra:up`, que también migra; arranca la API y `ng serve`)             |
| Contrato OpenAPI y cliente Angular | `npm run api:generate` (tras cambiar la API; la CI lo comprueba con `npm run api:check`)                |
| Migraciones                        | `npm run db:generate -w @gestocolecciones/backend`, `npm run db:migrate -w @gestocolecciones/backend`   |
| Despliegue con Docker (prueba)     | `deploy/smoke-test.sh` (imágenes de producción y compose de `deploy/`; guía en `docs/despliegue.md`)    |
