# 061. Compartir en redes con páginas Open Graph y tarjetas PNG

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El documento de diseño (#63) pide compartir colecciones e ítems públicos en redes con una vista previa atractiva (Open Graph), sin exponer nada privado. La web es una SPA: los rastreadores de las redes no ejecutan JavaScript, así que no ven los metadatos que pondría Angular. Hace falta una respuesta HTML del servidor y una imagen por cada cosa compartida.

## Decisión

1. **Enlace para compartir propio, `/s/…`**: `/s/c/{collectionId}` y `/s/c/{collectionId}/i/{itemId}`. El nginx de la web lo reenvía a `/api/v1/share/…` (con `^~` para que la regla de ficheros `.png` no lo capture); en desarrollo lo hace `proxy.conf.json`. Si la web recibe la ruta (p. ej. desde el service worker), Angular redirige a la vista pública.
2. **Página mínima del servidor** (`showcase`, `ShareController`): HTML sin scripts ni estilos con `og:*` y `twitter:card=summary_large_image`, `og:url` en el propio enlace `/s/…` (para que las redes vuelvan a leer los metadatos de ahí) y una redirección inmediata (`meta refresh`) a `/c/…` para las personas. Los textos se escapan siempre.
3. **Tarjeta PNG de 1200×630** dibujada con **Satori** (árbol de estilos a SVG con el texto convertido en trazos) y pasada a PNG con **sharp**, que ya usa `media`, en lugar de resvg: misma calidad sin otra dependencia nativa. Las fuentes de la marca (Bricolage Grotesque y Nunito, subconjunto latino en WOFF de `@fontsource`) van en el paquete: no se depende de las fuentes del sistema. El color de fondo es el tono estable de la colección, el mismo que en la web.
4. **Nada privado**: se reutilizan `GetPublicCollection` y `GetSharedItem`, los mismos casos de uso que las vistas públicas. Lo privado, lo oculto y lo que no existe responden 404. La tarjeta solo lleva nombre, descripción o colección, autor con su perfil público y número de ítems visibles. Las colecciones compartidas por enlace (`unlisted`) tienen vista previa, porque quien comparte ya da el enlace, pero llevan `noindex`.
5. **Caché**: un decorador (`CachingShareCardRenderer`) guarda en memoria las últimas 500 tarjetas por el hash de su contenido; si cambia el nombre o el número de ítems, se dibuja otra. Las respuestas llevan `Cache-Control: public` corto (5 minutos la página, 10 la tarjeta) para que lo que deja de ser público desaparezca pronto. Las tarjetas tienen además un límite de 60 por minuto y cliente.
6. **Idioma**: `?lang=es|en` (el de quien comparte) elige los rótulos de la tarjeta y la página.
7. **Botón «Compartir»** en la colección y el ítem públicos: usa la Web Share API y, si no hay, copia el enlace al portapapeles.

## Alternativas

- Renderizado en servidor (SSR) de toda la web: resolvería los metadatos de cualquier página, pero cambia el despliegue y el arranque de la SPA por una sola funcionalidad.
- Detectar rastreadores por `User-Agent` en nginx: frágil y difícil de probar.
- Guardar las tarjetas en el almacenamiento de fotos: sobrevive a reinicios, pero hay que invalidarlas al cambiar la colección; la caché por contenido no lo necesita y dibujar una tarjeta cuesta unos cientos de milisegundos.

## Consecuencias

- Positivas: vistas previas con la marca en cualquier red; nada nuevo en la base de datos.
- Negativas o riesgos: con varias réplicas, cada una tiene su caché. Los caracteres fuera del alfabeto latino no tienen fuente en la tarjeta y no se ven (la página sí los lleva). Un CDN delante de la web necesita también la regla de `/s/`.
