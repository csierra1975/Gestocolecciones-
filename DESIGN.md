# Sistema visual de Gestocolecciones

Decisiones visuales del producto. Lo aplican la skill de frontend (`.claude/skills/frontend`) y cualquier herramienta de diseño que lea `DESIGN.md` (Hallmark lo trata como sistema bloqueado). Cambiar algo aquí es una decisión de producto: hazlo en un PR propio.

Estado: **en uso** desde la fase 2 (pantallas de colecciones e ítems).

## Carácter

Una app de coleccionista para disfrutar, no una herramienta de oficina: **moderna, colorida y amable**. Color con contrastes suaves (pasteles con texto oscuro del mismo tono, nada de blanco y negro puros) y un minimalismo moderado: aire y orden, pero con color, formas redondeadas y algún detalle con personalidad. Las protagonistas siguen siendo las colecciones, las portadas y las fotos de los ítems.

## Base técnica

- PrimeNG en modo con estilos, preset **Aura** de `@primeuix/themes` extendido con `definePreset` en `apps/frontend/src/app/core/theme/gesto-preset.ts`.
- Tokens propios (tonos, radios de tarjeta, sombra suave, fondo de página) en `apps/frontend/src/styles.scss`, siempre con `light-dark()` para el modo oscuro (`.app-dark`).

## Color

| Rol     | Valor                                                                                   | Uso                                                    |
| ------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Primary | paleta **violet** (600 `#7C3AED` en claro, 300 `#C4B5FD` en oscuro)                     | Acción principal, enlaces, foco, navegación activa     |
| Surface | neutros con tinte **lavanda** (50 `#FAF8FD` fondo de página, 0 `#FFFFFF` paneles)       | Fondo de página y paneles; el texto es 800 `#322D42`   |
| Tonos   | **lilac, mint, coral, sky, sun, rose**: fondo pastel, texto oscuro del tono y un acento | Tarjetas de colección, cabeceras y etiquetas de estado |
| Error   | paleta **red** del preset                                                               | Errores                                                |

- Cada colección tiene un tono estable calculado a partir de su id (`shared/ui/tone.ts`). Su tarjeta y la cabecera de sus páginas usan ese tono.
- Estados de un ítem: en la colección = mint, lo quiero = rose, pedido = lilac, prestado = sky, vendido = sun. El color siempre acompaña al texto, nunca lo sustituye.
- Contraste: texto del tono sobre su fondo ≥ 6:1; texto normal ≥ 4,5:1; controles ≥ 3:1. Suave a la vista, pero siempre AA.
- Sin degradados.

## Tipografía

- Familia: **Nunito** (variable, autoalojada con `@fontsource-variable/nunito`), con respaldo `system-ui, sans-serif`. Redondeada y cercana.
- Cuerpo a 16 px; títulos en peso 800; etiquetas y botones en 700.
- Números tabulares (`font-variant-numeric: tabular-nums`) en tablas, precios y estadísticas.

## Forma

- Radios: 6 (chips pequeños), 10 (inputs), 14 (controles), 18 (paneles), 20 (tarjetas y cabeceras), 24 (diálogos), píldora (botones, etiquetas y enlaces de navegación).
- Paneles blancos con una sombra muy suave sobre el fondo lavanda, en vez de bordes duros.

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
