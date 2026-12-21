# 073. Etiquetas de IGDB para distinguir juegos con el mismo nombre

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Al buscar un juego por título salen a menudo varios con el mismo nombre o casi: el original y su remake, recopilatorios («Master Collection Vol. 2»), spin-offs, ediciones de otra generación. El año y las plataformas ayudan, pero no siempre bastan. IGDB clasifica cada juego con varias familias de etiquetas (géneros, temas, modos de juego, perspectivas y palabras clave) que permiten distinguirlos («Stealth», «Survival», «Multiplayer», «remake»...). La persona responsable del proyecto pidió aprovecharlas para identificar el juego. También servirán a la búsqueda por voz, que extraerá más características que el título.

## Decisión

1. **Cada candidato trae sus etiquetas.** `GameCandidate` gana `tags`: en IGDB, géneros, temas, modos, perspectivas y las 15 primeras palabras clave, en ese orden (se piden expandidas en la misma consulta de búsqueda, sin llamadas extra); en RAWG, géneros y las 15 primeras etiquetas en inglés. Sin repetir (sin distinguir mayúsculas, tildes ni separadores) y en el idioma del proveedor: son datos del proveedor, no textos de la interfaz.
2. **`GET /metadata/search?tags=a,b` filtra por etiquetas.** Hasta 5, de hasta 40 caracteres. Quedan solo los juegos que las tienen todas; una etiqueta pedida encaja con una del juego si está contenida en ella, sin mayúsculas ni tildes («stealth» encaja con «Stealth action»).
3. **El filtro se aplica en nuestro lado, no en la consulta al proveedor.** Con etiquetas, `GameQuery.providerLimit` pide 40 candidatos (máximo por página de RAWG) en lugar de `limit`, `SearchGames` filtra y corta en `limit`. Así el filtro es el mismo para IGDB, RAWG y el catálogo, y la clave de caché no incluye las etiquetas: cambiar de etiquetas sobre la misma búsqueda no gasta cuota.
4. **El catálogo compartido guarda las etiquetas** en los datos de la ficha (`catalogDataOf`) y también se filtra por ellas; si con las etiquetas no queda nada, se pregunta al proveedor como cuando no hay coincidencias. Las fichas guardadas antes usan sus géneros como etiquetas hasta que se refrescan.
5. **En la interfaz**, cada candidato muestra sus primeras etiquetas y, encima de los resultados, «Afinar por etiquetas» propone las elegidas y las 12 más repetidas entre los resultados como botones conmutables; al elegir una se repite la búsqueda con ella.

## Alternativas

- Filtrar en IGDB con su campo `tags` (números que codifican tema, género o palabra clave) o con `where genres = (...)`: exige traducir antes cada texto a ids con consultas a `/genres`, `/themes` y `/keywords` (más cuota) y no vale para RAWG ni para el catálogo.
- Filtrar solo en el navegador sobre los resultados ya cargados: no encuentra el juego si no estaba entre los 10 primeros, que es justo el caso con muchos homónimos.
- Ordenar por número de etiquetas coincidentes en vez de exigir todas: con botones que la persona elige, «todas» es lo que se espera de un filtro.

## Consecuencias

- Positivas: se distinguen remakes, recopilatorios y spin-offs sin salir del buscador; cambiar de etiquetas no gasta cuota del proveedor; la búsqueda por voz podrá mandar etiquetas por la misma API.
- Negativas o riesgos: las etiquetas llegan en inglés, como las da el proveedor. Con etiquetas se piden 40 candidatos en vez de 10, respuestas algo más grandes. Un juego que no esté entre los 40 primeros de la búsqueda no aparece aunque tenga las etiquetas; afinar el título sigue siendo la vía.
