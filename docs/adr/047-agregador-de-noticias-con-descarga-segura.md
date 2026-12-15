# 047. Agregador de noticias con descarga segura de feeds

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad quiere ver noticias de prensa de videojuegos y retro sin salir de la aplicación (#49, fuentes elegidas en #51). Descargar feeds de terceros desde el servidor abre tres riesgos: que alguien apunte una fuente a la red interna (SSRF), que un feed hostil gaste memoria o tiempo (cuerpos enormes, entidades XML que se expanden, goteo lento) y que su contenido inyecte HTML o enlaces peligrosos en la interfaz.

## Decisión

1. **Módulo `news`.** Dos tablas: `news_sources` (nombre, URL única, resultado de la última descarga y fallos seguidos) y `news_items` (fuente, `guid`, título, resumen, enlace, fecha de publicación), con clave única `(source_id, guid)` y borrado en cascada desde la fuente. Las noticias nuevas se insertan con `ON CONFLICT DO NOTHING`, así que varias réplicas pueden descargar a la vez sin duplicar.
2. **Las fuentes son datos, no código.** Solo un administrador (`@Roles('admin')`) las da de alta, lista, descarga a mano o borra (`/admin/news/sources`). No se siembra ninguna en las migraciones: las fuentes de ejemplo de #51 (3DJuegos, Vandal, VidaExtra, Espinof) están en `docs/fuentes-de-noticias.md` como pendientes de verificar, y se registran desde la API cuando se haya comprobado su feed. Máximo 30 fuentes.
3. **URL de la fuente.** Solo `https`, puerto 443, sin credenciales, con nombre de dominio público (se rechazan IP literales, `localhost`, `.local` e `.internal`).
4. **Descarga (`HttpsFeedFetcher`, sobre `node:https`).**
   - **Anti-SSRF al conectar:** una función `lookup` propia resuelve el nombre y rechaza la conexión si **alguna** de las direcciones es privada, de bucle, de enlace local, CGNAT, multicast, de documentación o de metadatos de la nube (IPv4 e IPv6, incluidas las IPv4 mapeadas, NAT64 y 6to4). Comprobar en el momento de conectar, y no antes, evita el rebinding de DNS.
   - Sin redirecciones: un 3xx es un fallo, no se sigue.
   - Tiempo total máximo de 10 s (también contra goteo lento), tamaño máximo de 1 MB (se corta en cuanto se supera, y por `Content-Length` si lo declara), solo `Content-Type` XML, `Accept-Encoding: identity` y se rechaza un cuerpo comprimido (sin bombas de descompresión).
5. **Lectura (`parseFeed`).** Antes de analizar se valida que el XML esté bien formado y se rechaza cualquier documento con `<!DOCTYPE` o `<!ENTITY` (XXE y expansión de entidades). Se admiten RSS 2.0 y Atom. De cada entrada se guardan como mucho 50 por descarga.
6. **Saneado.** Título (200 caracteres) y resumen (400) se convierten a **texto plano**: se quitan etiquetas, `script` y `style`, se decodifican entidades, se eliminan caracteres de control y se recorta. El enlace solo puede ser `http` o `https` y sin credenciales. Las fechas futuras se recortan a «ahora». El frontend pinta todo como texto y enlaza al original con `target="_blank"` y `rel="noopener noreferrer nofollow ugc"`; no hay vistas previas, imágenes ni contenido de terceros incrustado.
7. **Programación.** Una pasada periódica en el propio proceso (`NEWS_REFRESH_ENABLED`, por defecto activa, cada `NEWS_REFRESH_INTERVAL_MINUTES`, 60 por defecto), una fuente tras otra y una pasada a la vez. Cada fallo se anota en la fuente con un código estable (`feed_timeout`, `feed_too_large`...) y suma a `consecutiveFailures`; con 10 seguidos la pasada automática la deja de intentar hasta que un administrador la descargue a mano. Tras cada pasada se borran las noticias de más de 90 días. Los errores no tumban el servidor.
8. **Lectura pública.** `GET /news` no requiere sesión; admite filtro por `sourceId` y paginación por cursor opaco (más reciente primero).

## Consecuencias

- Un administrador no puede usar el servidor para llegar a la red interna ni a los metadatos de la nube, ni siquiera con un DNS que cambie entre la validación y la conexión.
- Un feed hostil como mucho produce un fallo anotado en su fuente.
- Si una fuente cambia su URL o deja de publicar hay que actualizarla a mano (se ve en el estado de la última descarga).
- No se respeta `ETag` ni `If-Modified-Since`: cada hora se descarga el feed entero (hasta 1 MB por fuente). Es aceptable con pocas fuentes; si crecen, se añadirá la descarga condicional.
- Las réplicas descargan por separado (cada una su pasada); el coste es duplicar peticiones a las fuentes, no datos duplicados.
