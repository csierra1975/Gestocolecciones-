# 025. PrimeNG como librería de componentes del frontend

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

El diseño dejaba abierta la elección entre Angular Material y PrimeNG. Hacen falta tablas avanzadas, formularios dinámicos y accesibilidad WCAG 2.2 AA.

## Decisión

PrimeNG con el tema Aura (`@primeuix/themes`), elegido por el responsable del proyecto el 13-12-2026.

## Alternativas

- Angular Material: oficial y muy estable, pero con un catálogo de componentes más reducido.

## Consecuencias

- Positivas: catálogo amplio (tablas, filtros, selectores) que encaja con listados y formularios dinámicos.
- Negativas: dependencia de un tercero con cambios frecuentes entre versiones; el tema añade unos 115 kB al bundle inicial.
