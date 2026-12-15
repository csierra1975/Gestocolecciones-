# Fuentes de noticias

El agregador (ADR 047) no trae fuentes de serie: las registra un administrador en `/news/sources` o con `POST /api/v1/admin/news/sources` (`{ "name": "...", "url": "https://..." }`). Solo se admiten feeds RSS 2.0 o Atom por `https`.

## Candidatas (#51)

La comunidad eligió prensa de videojuegos y retro. Estas son las candidatas propuestas. **Ninguna está verificada todavía**: desde el entorno de desarrollo no se puede acceder a esos sitios, así que no se han comprobado sus direcciones de feed ni sus condiciones de uso. No se registran hasta hacerlo.

| Medio     | Tema                | Dirección del feed                | Estado        |
| --------- | ------------------- | --------------------------------- | ------------- |
| 3DJuegos  | Videojuegos         | por confirmar en la web del medio | Por verificar |
| Vandal    | Videojuegos         | por confirmar en la web del medio | Por verificar |
| VidaExtra | Videojuegos y retro | por confirmar en la web del medio | Por verificar |
| Espinof   | Cine y series       | por confirmar en la web del medio | Por verificar |

## Antes de registrar una fuente

1. Abre el feed en el navegador y comprueba que es un RSS o Atom válido y que la dirección es `https` con un dominio público.
2. Revisa las condiciones de uso del medio: la aplicación solo guarda título, un resumen corto en texto plano y el enlace al original, y siempre enlaza a su web.
3. Regístralo desde `/news/sources` y pulsa «Descargar ahora»: la fila muestra el último error (`feed_timeout`, `feed_content_type`...) si algo falla.
