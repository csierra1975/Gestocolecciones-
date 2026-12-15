# Fuentes de noticias

El agregador (ADR 047) no trae fuentes de serie: las registra un administrador en `/news/sources` o con `POST /api/v1/admin/news/sources` (`{ "name": "...", "url": "https://..." }`). Solo se admiten feeds RSS 2.0 o Atom por `https`.

## Candidatas (#51)

La comunidad eligió prensa de videojuegos y retro. Las direcciones se localizaron el 2026-12-15 en las propias webs de los medios y se abrieron con una herramienta de lectura web, que las ve como RSS 2.0. **Todavía no se han descargado con el servidor de la aplicación**: el botón «Descargar ahora» de `/news/sources` es la comprobación definitiva. Tampoco se han revisado las condiciones de uso de cada medio.

| Medio          | Tema                | Dirección del feed                         | Estado                                                    |
| -------------- | ------------------- | ------------------------------------------ | --------------------------------------------------------- |
| 3DJuegos       | Videojuegos         | `https://www.3djuegos.com/index.xml`       | Enlazada desde su web; evitar la de FeedBurner (redirige) |
| Vandal         | Videojuegos         | `https://vandal.elespanol.com/xml.cgi`     | Encontrada en un agregador; la copia leída era antigua    |
| VidaExtra      | Videojuegos y retro | `https://www.vidaextra.com/index.xml`      | La anuncia su propia web                                  |
| Espinof        | Cine y series       | `https://www.espinof.com/index.xml`        | Misma estructura que VidaExtra; la web no la anuncia      |
| Time Extension | Retro (en inglés)   | `https://www.timeextension.com/feeds/news` | Listada como feed de noticias retro                       |

## Antes de registrar una fuente

1. Revisa las condiciones de uso del medio: la aplicación solo guarda título, un resumen corto en texto plano y el enlace al original, y siempre enlaza a su web.
2. Regístrala desde `/news/sources` y pulsa «Descargar ahora»: la fila muestra el último error (`feed_http_status`, `feed_content_type`, `feed_redirect_not_followed`...) si algo falla.
3. Si una dirección redirige o sirve el feed como `text/html`, la aplicación la rechaza por seguridad: busca la dirección final del feed.
