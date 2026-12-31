# Sistema visual de Gestocolecciones

Decisiones visuales del producto. Lo aplican la skill de frontend (`.claude/skills/frontend`) y cualquier herramienta de diseño que lea `DESIGN.md` (Hallmark lo trata como sistema bloqueado). Cambiar algo aquí es una decisión de producto: hazlo en un PR propio.

Estado: **en uso** desde la fase 2 (pantallas de colecciones e ítems).

## Carácter

Una app de coleccionista para disfrutar, no una herramienta de oficina ni una plantilla: **álbum de pegatinas**. Colores vivos y saturados rellenando tarjetas y cabeceras, siempre con texto de tinta oscura encima (vivos, pero sin choques de color ni blanco y negro puros en grandes superficies). Contorno de tinta de 2 px y **sombra sólida desplazada**, como una pegatina sobre papel; tarjetas de colección con otra carta asomando detrás; papel washi con una trama de puntos. Minimalismo moderado: orden y aire, con detalles con personalidad. Las protagonistas siguen siendo las colecciones, las portadas y las fotos de los ítems.

## Base técnica

- PrimeNG en modo con estilos, preset **Aura** de `@primeuix/themes` extendido con `definePreset` en `apps/frontend/src/app/core/theme/gesto-preset.ts` (paletas propias `grape` y `paper`, botones en píldora, foco de 3 px).
- Tokens propios (`--gc-*`: tinta, papel, rellenos y tintes, contorno, sombras, curvas) y clases de estilo (`.tone--*`, `.tone-hero`, `.tone-chip`, `.panel`, `.gc-rise`) en `apps/frontend/src/styles.scss`, siempre con `light-dark()` para el modo oscuro (`.app-dark`).

## Color

| Rol     | Valor                                                                                                                                      | Uso                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Primary | paleta **vermilion**, bermellón (600 `#C92410` en claro, 300 `#FF9A87` en oscuro)                                                          | Acción principal, enlaces y foco                              |
| Surface | paleta **paper**, papel washi (50 `#FBF1DC` página, 0 `#FFFCF4` paneles) hasta tinta sumi 900 `#1C1620`                                    | Fondo de página, paneles, texto y contornos                   |
| Tonos   | **grape** (glicina), **mint** (verde brote), **coral** (bermellón), **sky** (azul), **sun** (amarillo) y **bubblegum** (cerezo), con tinte | Tarjetas de colección, cabeceras, lomos y etiquetas de estado |
| Error   | paleta **red** del preset                                                                                                                  | Errores                                                       |

- La paleta se inspira en Ōkami. La navegación activa va en amarillo sol.
- **Trazo de pincel** (`public/brush/`): brochazo bajo los títulos, lomo pintado en las filas de la lista y, en cabeceras, tarjetas de colección y portadas sin imagen, la figura de su tono (`--brush-figure`: espiral en glicina, hojas en verde, sol en bermellón, ola en azul, ensō en amarillo y flor en cerezo) con una pasada ancha de otro color (`--brush-sweep`). Los títulos de panel llevan un subrayado corto de color. Es decorativo: el del título de la página reserva su hueco debajo para no pisar el texto; los demás no ocupan sitio. Las fotos y portadas reales no se tocan.
- Cada colección tiene un tono estable calculado a partir de su id (`shared/ui/tone.ts`). Su tarjeta y la cabecera de sus páginas (`.tone-hero`) usan ese tono.
- Estados de un ítem: en la colección = mint, lo quiero = bubblegum, pedido = grape, prestado = sky, vendido = sun (`statusTone()`). En la lista, el estado colorea también el lomo de la fila. El color siempre acompaña al texto, nunca lo sustituye.
- Sobre un relleno vivo el texto es siempre tinta (`--gc-on-color`, ≥ 5:1). El elemento que pinta el relleno lleva la clase `gc-vivid` (o `tone-hero`), que pasa a tinta también los enlaces, el texto secundario y los botones sin relleno. Texto normal ≥ 4,5:1; controles y contornos ≥ 3:1.
- Sin degradados (la trama de puntos del papel es la única textura).

## Tipografía

- Títulos: **Bricolage Grotesque** (variable, `@fontsource-variable/bricolage-grotesque`) en peso 800, interletrado −0,02 em. Le da personalidad a la marca, cabeceras y títulos de tarjetas e ítems.
- Cuerpo: **Nunito** (variable, `@fontsource-variable/nunito`), con respaldo `system-ui, sans-serif`. Cuerpo a 16 px; etiquetas y botones en 700–800.
- Números tabulares (`font-variant-numeric: tabular-nums`) en tablas, precios y estadísticas.

## Forma

- Radios: 6 (chips pequeños), 10–12 (inputs y controles), 18 (paneles), 22 (tarjetas y cabeceras), píldora (botones, etiquetas y enlaces de navegación).
- Contorno `--gc-outline` (2 px de tinta) y sombra `--gc-shadow-pop` (3 px) o `--gc-shadow-pop-lg` (4 px) en tarjetas, cabeceras, paneles y botones. La sombra son dos capas: la sólida de tinta, desplazada, y otra difusa muy leve debajo (`--gc-shadow-soft`) que da relieve. No se usan sombras difusas sueltas ni otras medidas.
- Una sola rotación ligera por elemento (−1° a 2°) para el efecto de pegatina; nunca en texto largo ni en formularios.

## Espaciado y layout

- Escala de 4 px: 4, 8, 12, 16, 24, 32, 48, 64.
- Contenedor máximo 1280 px centrado; medida de texto 60–75 caracteres.
- Navegación: cuatro grupos con icono (Mis colecciones, Comunidad, Tratos y Cuenta) que se despliegan. Desde 1024 px van en una fila de la cabecera; por debajo, en una barra inferior. Mensajes y Avisos quedan siempre a la vista. El grupo de la pantalla actual va en amarillo sol (`app-nav.component.ts`).

## Controles y contenedores

- **Una acción es un botón con icono**, también si navega (`a[pButton]`). Relleno bermellón para la principal, una por zona; `severity="contrast" [outlined]="true"` (cartulina con texto de tinta) para el resto. No hay botones de solo texto con etiqueta ni enlaces que hagan de botón.
- **Volver** es siempre `<app-back-link>`: arriba a la izquierda, en la misma fila que «¿Cómo funciona?».
- **Un nombre que se abre** (colección, ítem, persona) va en negrita y sin subrayar. El subrayado queda para las webs de fuera y los enlaces dentro de una frase.
- **Nada suelto sobre el papel**: filtros, formularios y controles van dentro de una tarjeta (`.panel`, o `.gc-card` en las listas). Dos grupos de controles seguidos comparten tarjeta, separados por una línea discontinua. Quedan fuera los títulos, su introducción, los botones de la cabecera y las pestañas.
- **Campos**: los nativos (`select`, `input`, `textarea`) se ven como los de PrimeNG desde `styles.scss`; no se les da estilo en cada pantalla.
- **Pestañas y filtros rápidos**: `.gc-tabs` y `.gc-tab`; la activa, en amarillo sol.
- **Anchos de página**: `--gc-page-narrow` (formularios), `--gc-page-medium` (listas y fichas) y `--gc-page-wide` (colecciones y rejillas).
- En el móvil, la cabecera de una colección deja a la vista las tres acciones más usadas y guarda el resto en «Más».

## Movimiento

Sutil y con un pequeño rebote, nunca decorativo en bucle. Solo se animan `transform`, `translate`, `rotate` y `opacity`.

- **Entrada**: tarjetas, filas y paneles suben y aparecen con `.gc-rise` (360 ms, `--gc-ease-out`), escalonados 45 ms con la variable `--i` (máximo 24 pasos).
- **Hover**: la tarjeta se levanta (`translate` −3 px, rotación leve) y la carta de detrás se abre en abanico; filas y botones se desplazan hacia su sombra al pulsar. 150–250 ms con `--gc-ease-pop`.
- **Página**: al cambiar de pantalla, la nueva entra con un desplazamiento de 14 px (220 ms), en sentido contrario al volver. Al abrir una colección, su tarjeta crece hasta ser la cabecera (280 ms). Usa View Transitions (`core/layout/page-transition.ts`); un navegador sin soporte cambia de página sin animación.
- **Iconos**: el del botón se mueve un poco al pasar el ratón, y la flecha de «Volver» va hacia la izquierda. El corazón y el contador de avisos dan un saltito al cambiar (`.gc-hop`), una sola vez.
- **Marca**: las tres cartas del logo se abren al pasar el ratón.
- `prefers-reduced-motion: reduce` desactiva entradas, abanicos, desplazamientos y transiciones de página.

## Sin parpadeos ni saltos

- Un botón no cambia de tamaño al pasar por encima, al pulsarlo ni al cargar: el spinner va dentro del hueco que ya tiene y solo aparece si la respuesta tarda más de 150 ms.
- Al filtrar, buscar o cambiar de pestaña, lo anterior sigue a la vista (`.gc-refreshable` con `aria-busy`) hasta que llega lo nuevo. El esqueleto es solo para la primera carga.
- Lo que se levanta al pasar el ratón amplía su zona sensible para que el hover no entre y salga en los bordes.

## Imágenes

- Portadas en proporción del soporte (caja de videojuego aprox. 3:4), recortadas con `object-fit: cover`, con placeholder neutro mientras cargan. Las cartas van en 63:88 y enteras (`object-fit: contain`): no se recortan. Los libros, en 2:3 y también enteros, porque su formato varía.
- Fotos del usuario sin filtros; atribución visible del proveedor de metadatos cuando se muestren sus datos.

## Iconos

PrimeIcons 7 (`pi pi-*`, la última con licencia MIT), un solo set. Nunca emojis como iconos.
