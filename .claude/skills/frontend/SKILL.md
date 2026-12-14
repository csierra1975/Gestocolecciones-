---
name: frontend
description: Guía obligatoria para cualquier cambio en el frontend de Gestocolecciones (Angular zoneless con signals, PrimeNG, NgRx Signal Store, Transloco). Úsala al crear o modificar componentes, pantallas, rutas, stores, servicios de data-access, formularios dinámicos, estilos o tests del frontend. Incluye la guía visual (Material Design 3 aplicado con PrimeNG) y las reglas de calidad de UI.
---

# Frontend de Gestocolecciones

Angular (versión estable actual) con componentes standalone, signals y detección de cambios **zoneless**. Librería de componentes: **PrimeNG** con tema por design tokens. Estado con **NgRx Signal Store**. i18n con **Transloco**. Accesibilidad **WCAG 2.2 AA**.

Fuente de verdad: el [documento de diseño](https://claude.ai/artifact/6DsUTr6A75boDoL3Qg4eF7), los ADRs de `docs/adr/` y el sistema visual de [`DESIGN.md`](../../../DESIGN.md) en la raíz del repo.

## Antes de escribir código

1. Sitúa el cambio: `core` (singleton: interceptores, guards, layout), `shared` (componentes de presentación y utilidades reutilizables), `data-access` (clientes generados desde OpenAPI y servicios), `features/<feature>` (pantallas con lazy loading).
2. Busca si PrimeNG ya tiene el componente antes de crear uno propio.
3. Lee [`DESIGN.md`](../../../DESIGN.md) si el cambio toca algo visible.
4. Escribe el test del comportamiento (Angular Testing Library) junto al componente o store.

## Reglas que no se negocian

**Angular moderno**

- Solo componentes standalone, `ChangeDetectionStrategy.OnPush`, y nada que dependa de `zone.js`.
- Signals para el estado: `signal`, `computed`, `linkedSignal`, `resource`/`httpResource` cuando encaje. RxJS solo para flujos de eventos (debounce del buscador, SSE); conviértelo con `toSignal`.
- API de componentes con `input()`, `output()`, `model()`; inyección con `inject()`.
- Control flow nativo (`@if`, `@for` con `track`, `@switch`, `@defer`). Nunca `*ngIf` / `*ngFor`.
- Formularios reactivos tipados. Sin `any`; TypeScript `strict`.

**Capas**

- Contenedores (smart) orquestan: leen del store y lanzan acciones.
- Presentación (dumb): solo `input()` / `output()`, sin servicios inyectados.
- Un store por feature con NgRx Signal Store. El store **no** llama a `HttpClient`: llama a un servicio de `data-access`.
- Los clientes HTTP se **generan** desde el contrato OpenAPI del backend; no escribas a mano DTOs que ya existen en `@gestocolecciones/contracts` o en el cliente generado.
- Una feature solo importa de `shared`, `core` y `data-access`; nunca de otra feature (lo vigila el lint de fronteras).

**UI y diseño** (detalle en [references/ui-guidelines.md](references/ui-guidelines.md))

- Estilo del producto: álbum de pegatinas de coleccionista, moderno y con personalidad; nunca aspecto de oficina ni de plantilla. Rellenos vivos por colección y por estado con texto de tinta, contorno de tinta de 2 px y sombra sólida desplazada, papel crema con trama de puntos, Bricolage Grotesque en títulos y Nunito en cuerpo, entradas escalonadas (`.gc-rise`) y hover sutil con alternativa reducida (detalle en `DESIGN.md`).
- Componentes de PrimeNG con el preset del proyecto; ningún color, radio, sombra ni fuente literal fuera de los tokens.
- Material Design 3 como gramática: roles de color, escala tipográfica, escala de forma, capas de estado, navegación adaptativa por tamaño de ventana.
- Suelo de calidad inspirado en Hallmark: foco visible, `prefers-reduced-motion`, nada de datos inventados, nada de rasgos «hechos por IA» (eyebrows, mayúsculas espaciadas, degradados morados, tarjeta dentro de tarjeta, emojis como iconos).
- Cada pantalla tiene sus estados: cargando (skeleton), vacío (con acción), error (con reintento), y sin permisos.
- Responsive desde 360 px, sin scroll horizontal.

**Accesibilidad**

- HTML semántico primero; ARIA solo cuando no hay elemento nativo.
- Todo control usable con teclado, con foco visible y orden lógico. Objetivos táctiles de al menos 44×44 px.
- Contraste AA (4,5:1 texto, 3:1 componentes y texto grande) en claro y oscuro.
- Imágenes con `alt` útil (o vacío si son decorativas); iconos solos con `aria-label`.
- Cambios dinámicos anunciados (`LiveAnnouncer` del CDK o `aria-live`).

**i18n**

- Ningún texto visible en plantillas ni en TypeScript: todo por claves de Transloco (español e inglés al menos).
- Fechas, números y dinero con `Intl` según el idioma activo. El dinero llega como entero en unidades mínimas + moneda ISO 4217.
- Los errores del backend llegan como Problem Details con códigos: se traducen en el frontend.

**Seguridad**

- Token de acceso solo en memoria (nunca `localStorage` / `sessionStorage`). El refresh va en cookie HttpOnly que gestiona el navegador.
- Nunca `innerHTML` con datos de usuarios o proveedores; nunca `bypassSecurityTrust*`.
- Ninguna clave de API en el frontend; las llamadas a proveedores pasan por el backend.

## Checklist antes de dar por terminado un cambio

- [ ] Standalone, OnPush, signals, control flow nativo, sin `zone.js`.
- [ ] El componente de presentación no inyecta servicios; el store no usa `HttpClient`.
- [ ] Sin textos literales: todo con Transloco, en `es` y `en`.
- [ ] Sin colores, fuentes, radios ni sombras literales: solo tokens.
- [ ] Estados de carga, vacío y error resueltos.
- [ ] Navegable con teclado, foco visible, contraste AA, probado a 360 px y en modo oscuro.
- [ ] Tests de comportamiento con Angular Testing Library; e2e con Playwright si es un flujo crítico.
- [ ] Pasan `npm run lint`, `npm run typecheck` y `npm test`.

## Referencias

- [references/architecture.md](references/architecture.md): estructura de carpetas, stores, data-access, formularios dinámicos, interceptores, rutas.
- [references/ui-guidelines.md](references/ui-guidelines.md): Material Design 3 con PrimeNG, layout adaptativo, estados, movimiento y el suelo de calidad anti «AI slop».
- [references/testing.md](references/testing.md): qué y cómo probar en el frontend.
- [`DESIGN.md`](../../../DESIGN.md): tokens y decisiones visuales del producto.
- Páginas públicas o de marketing (portal, perfil público, landing): si está instalada la skill [Hallmark](https://github.com/nutlope/hallmark), úsala con `/hallmark audit <ruta>` para revisarlas; respeta `DESIGN.md`, que Hallmark trata como sistema bloqueado.
