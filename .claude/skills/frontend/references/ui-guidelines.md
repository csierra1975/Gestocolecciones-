# Guía de UI: Material Design 3 con PrimeNG

Gestocolecciones usa **PrimeNG** como librería de componentes y **Material Design 3** (la guía de diseño actual de Google, incluida su variante _Expressive_) como gramática visual: roles de color, tipografía, forma, estados, movimiento y layout adaptativo. Por encima, un **suelo de calidad** tomado de la skill Hallmark para que la interfaz no parezca generada por IA.

Los valores concretos (paleta, fuentes, radios) están en [`DESIGN.md`](../../../../DESIGN.md). Esta guía dice cómo aplicarlos.

## 1. Tema y tokens

- El tema se define una vez en `core/theme/gesto-preset.ts` con `definePreset` sobre el preset **Aura** de `@primeuix/themes`, y se registra con `providePrimeNG` en `app.config.ts`. Modo oscuro con `darkModeSelector: '.app-dark'`; todos los tokens llevan variante clara y oscura con `light-dark()`.
- **Estilo del producto** (decisión de la persona): álbum de pegatinas de coleccionista; ni de oficina, ni «profesional», ni con aspecto de plantilla. Colores vivos y saturados rellenando tarjetas y cabeceras, siempre con texto de tinta (`--gc-on-color`), sin choques de contraste. Los tonos (`tone tone--grape|mint|coral|sky|sun|bubblegum`, que definen `--tone` y `--tone-tint`) dan color a tarjetas, cabeceras (`.tone-hero`), lomos y etiquetas (`.tone-chip`); `toneFor(id)` da a cada colección su color estable y `statusTone()` a cada estado. Paneles (`.panel`) blancos con contorno de tinta (`--gc-outline`) y sombra sólida desplazada (`--gc-shadow-pop`), botones y etiquetas en píldora, títulos en Bricolage Grotesque 800 y cuerpo en Nunito.
- Se personaliza en este orden: **tokens semánticos** del preset (`primary`, `colorScheme.light/dark.surface`, `focusRing`...) → tokens de componente en el preset → como último recurso, `pt` (pass-through) o clases. Nunca CSS que pise clases internas `.p-*` con `!important`.
- En los estilos propios, solo variables CSS del tema (`var(--p-primary-color)`, `var(--p-surface-100)`, `var(--p-content-border-radius)`...) o las variables del proyecto (`--gc-*`, `--tone-*`) definidas en `src/styles.scss`. **Ningún color, fuente, sombra ni radio literal** fuera de esos ficheros.
- Espaciado en una escala de 4 px (4, 8, 12, 16, 24, 32, 48, 64). Nada de valores sueltos como 13 px.

## 2. Material Design 3 aplicado

**Color por roles, no por tono.** Piensa en `primary`, `on-primary`, `primary-container`, `secondary`, `tertiary`, `error`, `surface` y sus niveles de contenedor, `outline`. En PrimeNG eso se traduce a los tokens `primary.*`, `surface.*`, `highlight.*`, `content.*`, `formField.*`. Un solo color de acento domina; el resto son superficies neutras.

**Elevación.** En este proyecto la elevación es de pegatina: contorno de tinta y sombra sólida desplazada (`--gc-shadow-pop`, `--gc-shadow-pop-lg`) para tarjetas, cabeceras, paneles y botones; esos tokens ya llevan una segunda capa difusa muy leve. Nunca otras sombras ni una tarjeta dentro de otra.

**Acciones.** Una acción es un botón con icono (`pButton`), aunque navegue; volver es `<app-back-link>`; los controles van dentro de una tarjeta. Las reglas completas, en «Controles y contenedores» de `DESIGN.md`.

**Tipografía en escala M3**: display, headline, title, body, label, cada uno en tamaños L/M/S. Body a 16 px como mínimo. Dos familias: `--gc-font-display` (Bricolage Grotesque) para títulos y `--gc-font-body` (Nunito) para el resto. Los títulos en un peso y un color.

**Forma.** Escala de radios: extra-small 4, small 8, medium 12, large 16, extra-large 28, full. Un radio por nivel de anidamiento: un botón dentro de una tarjeta no comparte radio con la tarjeta.

**Capas de estado.** Todo control tiene estados hover, focus, pressed, disabled, y si aplica selected, loading y error, expresados como capa de opacidad sobre el color base (aprox. hover 8 %, focus y pressed 10–12 %). Los componentes PrimeNG ya los traen: no los anules.

**Movimiento.** Transiciones cortas (150–360 ms) con `--gc-ease-out` para entradas y `--gc-ease-pop` (rebote leve) para hover y pulsación. Listas y tarjetas entran con `.gc-rise` y `[style.--i]="$index"` (escalonado de 45 ms). Solo se animan `transform`, `translate`, `rotate` y `opacity`; para hover usa las propiedades `translate`/`rotate` y deja `transform` a la animación de entrada. Todo movimiento tiene alternativa con `prefers-reduced-motion: reduce`. Expresividad con mesura: un momento destacado por pantalla (añadir un ítem, completar un set), no animación decorativa por todas partes.

**Layout adaptativo por clase de ventana**:

| Clase     | Ancho       | Navegación                           | Contenido                                             |
| --------- | ----------- | ------------------------------------ | ----------------------------------------------------- |
| Compacta  | < 600 px    | Barra inferior (3–5 destinos) o menú | Una columna, listas                                   |
| Media     | 600–839 px  | Rail lateral                         | Una o dos columnas                                    |
| Expandida | 840–1199 px | Rail o drawer                        | Lista + detalle                                       |
| Grande    | ≥ 1200 px   | Drawer fijo                          | Lista + detalle, contenedor con ancho máximo centrado |

Usa `BreakpointObserver` del CDK expuesto como signal. El contenedor tiene ancho máximo: en pantallas muy anchas crecen los márgenes, no las columnas ni la medida del texto (60–75 caracteres por línea).

**Objetivos táctiles** de 44–48 px, también en iconos.

## 3. Componentes PrimeNG por caso de uso

| Necesidad                                        | Componente                                                                                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listado de ítems con filtros, orden y paginación | `Table` (escritorio) / `DataView` (tarjetas o lista en móvil)                                                                                                                    |
| Portadas y fotos                                 | `Image`, `Galleria`                                                                                                                                                              |
| Formularios                                      | `InputText`, `InputNumber` (moneda con `mode="currency"`), `DatePicker`, `Select`, `MultiSelect`, `AutoComplete` (alta asistida), `Rating`, `FloatLabel`, `Message` para errores |
| Acciones                                         | `Button` (una sola variante primaria por pantalla), `SplitButton`, `Menu`                                                                                                        |
| Avisos                                           | `Toast` para resultados, `ConfirmDialog` para acciones destructivas                                                                                                              |
| Carga                                            | `Skeleton` con la forma del contenido; nunca un spinner de pantalla completa                                                                                                     |
| Etiquetas de estado                              | `Tag`, `Chip`                                                                                                                                                                    |
| Navegación                                       | `Menubar` / `PanelMenu` / `Drawer` según la clase de ventana                                                                                                                     |

Si PrimeNG no tiene algo, se construye con el CDK de Angular (a11y, overlays) antes que con otra librería.

## 4. Estados de cada pantalla

- **Cargando**: `Skeleton` con la forma real del contenido.
- **Vacío**: explica qué falta y ofrece la acción (_Aún no tienes colecciones. Crear colección_). Sin ilustraciones genéricas.
- **Error**: mensaje traducido desde el código del Problem Details y botón de reintento. Nunca un error técnico crudo.
- **Sin permiso / no encontrado**: página 404 común (el backend devuelve 404 también para lo ajeno).
- **Optimista**: tras guardar, feedback inmediato y `Toast` breve; si falla, se revierte y se avisa.

## 5. Suelo de calidad (adaptado de Hallmark)

[Hallmark](https://github.com/nutlope/hallmark) es una skill de diseño que define un «suelo» contra los rasgos que delatan una UI generada por IA. Estas reglas, adaptadas a una app Angular, son obligatorias:

1. Todo color y toda fuente pasan por un token. Ningún literal fuera de los ficheros de tema.
2. Nunca `transition: all`. Nunca animar `width`, `height`, `top` ni `left`.
3. `overflow-x: clip` en `html` y `body`; nunca `100vw` para anchos.
4. Columnas con imágenes en grid usan `minmax(0, 1fr)`; titulares largos con `overflow-wrap: break-word; min-width: 0`.
5. Todo elemento interactivo tiene `:focus-visible` inmediato y visible.
6. Toda animación tiene alternativa con `prefers-reduced-motion`.
7. **Nunca datos inventados**: ni métricas, ni testimonios, ni logos, ni recuentos de relleno. Si falta un dato, se muestra el estado vacío.
8. Sin _eyebrows_ (la etiqueta pequeña encima de cada título) y sin etiquetas en mayúsculas espaciadas o versalitas: etiquetas, cabeceras de tabla y chips en la fuente de cuerpo, un paso más pequeñas, en minúscula o tipo oración.
9. Sin cadenas de metadatos unidas por puntos medios, sin flechas pegadas al texto de un enlace, sin puntos de estado decorativos.
10. Nunca degradados morado-azul, tarjeta dentro de tarjeta, emojis como iconos ni ventanas de navegador dibujadas.
11. Una idea por pantalla; textos cortos y concretos del dominio (colecciones, ítems, plataformas), no frases de marketing genéricas.
12. Invariantes de página: un estilo de botón primario, un ancho de contenedor, un radio por nivel de anidamiento.

Para páginas públicas o de presentación (portal, perfil público, landing) se puede pasar la propia skill Hallmark si está instalada (`npx skills add nutlope/hallmark`): `/hallmark audit <ruta>` solo informa; un rediseño completo solo si la persona lo pide.

## 6. Accesibilidad (WCAG 2.2 AA)

- Contraste 4,5:1 para texto y 3:1 para texto grande y bordes de controles, en claro y oscuro.
- Foco visible y no tapado por cabeceras fijas (2.4.11).
- Objetivos de al menos 24×24 px (2.5.8); el proyecto apunta a 44.
- Sin depender solo del color para transmitir estado (añade icono o texto).
- Arrastrar siempre tiene alternativa con clic o teclado (2.5.7).
- Formularios con `label` asociado, errores enlazados con `aria-describedby` y sin pedir dos veces el mismo dato (3.3.7).
- Probar con teclado y con `@axe-core/playwright` en las pantallas clave.
