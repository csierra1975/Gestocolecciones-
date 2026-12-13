# Sistema visual de Gestocolecciones

Decisiones visuales del producto. Lo aplican la skill de frontend (`.claude/skills/frontend`) y cualquier herramienta de diseño que lea `DESIGN.md` (Hallmark lo trata como sistema bloqueado). Cambiar algo aquí es una decisión de producto: hazlo en un PR propio.

Estado: **propuesta inicial**, pendiente de validar con pantallas reales.

## Carácter

Una herramienta de coleccionista: ordenada, precisa y cálida. Las protagonistas son las portadas y las fotos de los ítems; la interfaz se aparta. Densidad media en escritorio (listados largos), cómoda en móvil.

## Base técnica

- PrimeNG en modo con estilos, preset **Material** de `@primeuix/themes` extendido con `definePreset` en `apps/frontend/src/app/core/theme/gesto-preset.ts`.
- Modo claro y oscuro (`.app-dark`), siguiendo el sistema por defecto y elegible en preferencias.

## Color

| Rol               | Valor de partida                                                                 | Uso                                              |
| ----------------- | -------------------------------------------------------------------------------- | ------------------------------------------------ |
| Primary           | paleta **teal** (500 `#009688`, 700 `#00796B` en claro; 300 `#4DB6AC` en oscuro) | Acción principal, selección, foco                |
| Tertiary / acento | paleta **amber** (500 `#FFC107`)                                                 | Solo valoraciones, logros y destacados puntuales |
| Surface           | grises neutros ligeramente cálidos (paleta `stone` / `zinc`)                     | Fondos y contenedores por niveles tonales        |
| Error             | paleta **red** del preset                                                        | Errores y acciones destructivas                  |

Un solo acento dominante. Sin degradados.

## Tipografía

- Familia: **Roboto Flex** (variable, autoalojada), con respaldo `system-ui, sans-serif`.
- Escala M3: display 57/45/36, headline 32/28/24, title 22/16/14, body 16/14/12, label 14/12/11 px.
- Cuerpo a 16 px; títulos en peso 500; números tabulares (`font-variant-numeric: tabular-nums`) en tablas, precios y estadísticas.

## Forma

Radios: 4 (chips, inputs), 8 (botones), 12 (tarjetas), 16 (diálogos), 28 (hojas inferiores), full (avatares, FAB).

## Espaciado y layout

- Escala de 4 px: 4, 8, 12, 16, 24, 32, 48, 64.
- Contenedor máximo 1280 px centrado; medida de texto 60–75 caracteres.
- Navegación: barra inferior (< 600 px), rail (600–1199 px), drawer fijo (≥ 1200 px).

## Movimiento

- Duraciones 100–300 ms; curvas M3 _standard_ y _emphasized_.
- Un momento expresivo por flujo (ítem añadido, set completado). Todo con alternativa reducida.

## Imágenes

- Portadas en proporción del soporte (caja de videojuego aprox. 3:4), recortadas con `object-fit: cover`, con placeholder neutro mientras cargan.
- Fotos del usuario sin filtros; atribución visible del proveedor de metadatos cuando se muestren sus datos.

## Iconos

PrimeIcons (`pi pi-*`), un solo set. Nunca emojis como iconos.
