# 070. Películas como segundo tipo de colección, con TMDB

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El issue #65 pide un segundo tipo de colección para comprobar que el `TypeRegistry` (ADR 004) y la ficha compartida (ADR 005) generalizan más allá de los videojuegos. Las películas son el caso natural: muchas personas tienen la misma película en ediciones distintas, y hace falta un proveedor de metadatos con buena cobertura en español.

## Decisión

- **Tipo `movies`** registrado en el `TypeRegistry` con una clase, `movie`. Sus campos son los de la copia: formato (DVD, Blu-ray, 4K...), región, sistema de vídeo, edición, empaque, número de discos, idiomas de audio y subtítulos, código de barras, tienda digital y si está vista. Lo de la obra (sinopsis, estreno, duración, géneros, dirección, reparto, póster) va en la ficha compartida (`catalog_entries`), con las mismas claves que los juegos cuando significan lo mismo (`summary`, `releaseDate`, `genres`, `coverUrl`). No hay migración: la ficha ya guarda los datos en JSONB y el ítem ya admite tipos sin plataforma.
- **TMDB** como proveedor de películas, detrás del mismo puerto `MetadataProvider`, que pasa a ser genérico (consulta, candidato y ficha). Caché, límite de peticiones (20 por segundo, la mitad de lo que admite TMDB), reintentos y circuit breaker son los mismos decoradores que IGDB y RAWG. El token («API Read Access Token») se lee de `TMDB_API_TOKEN` y va en la cabecera `Authorization`, nunca en la URL; sin token, las colecciones de películas solo tienen alta manual. El idioma de títulos y sinopsis se fija con `TMDB_LANGUAGE` (`es-ES`).
- **Catálogo compartido primero**: la búsqueda de películas consulta antes las fichas que ya existen (parecido de títulos por trigramas, el mismo umbral que los juegos) y solo pregunta a TMDB si no hay nada; la ficha de una película ya catalogada tampoco llama a TMDB. Como el catálogo puede tener una película homónima que no es la buscada, la interfaz ofrece «buscar en TMDB» (`skipCatalog=true`) y un filtro por año.
- **Alta asistida por tipo**: el enlace del ítem con su ficha pasa por `GetWorkSnapshot`, donde cada tipo de colección registra su fuente de metadatos (juegos con IGDB/RAWG, películas con TMDB). Un proveedor de otro tipo no se puede enlazar (una película en una colección de juegos responde 404), y un tipo sin fuente no tiene alta asistida.
- **Refresco**: la pasada periódica recibe una lista de fuentes (IGDB, RAWG, TMDB) y refresca cada ficha con la primera con la que tenga referencia.
- **Atribución**: TMDB exige citarlo con su logo y el aviso «This product uses the TMDB API but is not endorsed or certified by TMDB», y enlazar a themoviedb.org. La interfaz enlaza cada película a su página de TMDB y muestra el aviso junto al buscador. El uso es gratuito solo si no es comercial; antes de monetizar la app hace falta la licencia comercial de TMDB (igual que el acuerdo de partner de IGDB, ADR 028).

## Alternativas

- Un puerto distinto por tipo de obra, con sus propios decoradores: duplicaría la caché, los límites y el circuit breaker por cada tipo nuevo.
- OMDb: clave gratuita con 1.000 peticiones al día y datos sobre todo en inglés.
- Ir siempre a TMDB sin mirar el catálogo: gasta cuota en películas que ya tenemos y es más lento.

## Consecuencias

- Positivas: añadir un tipo es una definición, un adaptador y una fuente registrada; los decoradores y el catálogo compartido se reutilizan tal cual.
- Negativas o riesgos: el escáner de códigos, la identificación por foto, la valoración de mercado y la importación CSV siguen siendo solo de videojuegos. El logo de TMDB no se ha añadido aún a la sección de créditos (solo el aviso de texto y los enlaces).
