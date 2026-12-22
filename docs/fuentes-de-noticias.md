# Fuentes de noticias

El agregador (ADR 047) no trae fuentes de serie: las registra un administrador en `/news/sources` o con `POST /api/v1/admin/news/sources` (`{ "name": "...", "url": "https://..." }`). Solo se admiten feeds RSS 2.0 o Atom por `https`.

## Recomendadas (#51)

Aparecen en `/news/sources` para añadirlas con un clic. Las direcciones se descargaron y analizaron el 2026-12-22 (con `curl` y el lector de feeds de la aplicación, no con su descargador, que no sale a través del proxy del entorno de pruebas): «Descargar ahora» es la comprobación definitiva.

| Medio     | Tema                | Dirección del feed                         | Condiciones                                                   |
| --------- | ------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| VidaExtra | Videojuegos y retro | `https://www.vidaextra.com/feedburner.xml` | CC BY-NC (Webedia)                                            |
| 3DJuegos  | Videojuegos         | `https://www.3djuegos.com/feedburner.xml`  | Sin licencia declarada en el feed; aviso legal sin revisar    |
| Vandal    | Videojuegos         | `https://vandal.elespanol.com/xml.cgi`     | Se opone a las recopilaciones y exige permiso si es comercial |
| Espinof   | Cine y series       | `https://www.espinof.com/feedburner.xml`   | CC BY-NC (Webedia)                                            |
| Xataka    | Tecnología          | `https://www.xataka.com/feedburner.xml`    | CC BY-NC (Webedia)                                            |

Las direcciones `/index.xml` de estos medios redirigen y la aplicación no sigue redirecciones. Time Extension se descartó: prohíbe redistribuir su contenido sin permiso escrito.

## Antes de registrar una fuente

1. Revisa las condiciones de uso del medio: la aplicación solo guarda título, un resumen corto en texto plano y el enlace al original, y siempre enlaza a su web.
2. Regístrala desde `/news/sources` y pulsa «Descargar ahora»: la fila muestra el último error (`feed_http_status`, `feed_content_type`, `feed_redirect_not_followed`...) si algo falla.
3. Si una dirección redirige o sirve el feed como `text/html`, la aplicación la rechaza por seguridad: busca la dirección final del feed.
