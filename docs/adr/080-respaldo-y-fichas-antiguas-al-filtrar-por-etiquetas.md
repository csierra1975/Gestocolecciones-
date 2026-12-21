# 080. Respaldo y fichas antiguas al filtrar por etiquetas

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El filtro por etiquetas del ADR 073 dejaba dos huecos:

- La cadena de proveedores solo pasa al siguiente si uno falla: «sin resultados» es una respuesta válida (ADR 006). Pero el filtro se aplicaba después de la cadena, así que si IGDB respondía con juegos y ninguno tenía las etiquetas, la búsqueda quedaba vacía sin probar RAWG, que etiqueta de otra forma.
- Las fichas del catálogo guardadas antes del ADR 073 solo tienen géneros. Un filtro por tema las descartaba y, si otra ficha sí encajaba, se respondía solo con esa y el juego antiguo desaparecía sin aviso.

## Decisión

1. **El filtro pasa a la cadena.** `MetadataProviderChain.search` devuelve ya los juegos con todas las etiquetas. Con etiquetas, si en un proveedor no queda ninguno se prueba el siguiente; si no queda en ninguno, la respuesta es vacía (aunque el respaldo haya fallado). Sin etiquetas nada cambia: «sin resultados» no gasta la cuota del respaldo.
2. **Una ficha sin etiquetas guardadas no se descarta: se pregunta fuera.** Los candidatos del catálogo dicen si sus etiquetas están completas (`tagsComplete`). Si alguno con etiquetas incompletas no pasa el filtro, `SearchGames` consulta a los proveedores, que sí las conocen. Si fallan o no encuentran nada, valen los del catálogo que encajan.
3. **Las fichas antiguas se completan solas.** La migración 0044 pone a `NULL` el `fetched_at` de las fichas de juegos sin etiquetas y con referencia externa, y el refresco periódico, que empieza por las nunca consultadas, las pide primero. No necesita código nuevo y respeta el tamaño de lote y los límites de cada proveedor.

## Alternativas

- Mostrar las fichas antiguas aunque no se sepa si tienen la etiqueta: rompe lo que se espera de un filtro.
- Refrescar la ficha en la propia búsqueda: convierte una lectura en escritura y la alarga una llamada por ficha.
- Que el refresco busque siempre fichas sin etiquetas: si el proveedor ya no tiene la obra, se repetiría en cada pasada.

## Consecuencias

- Positivas: menos búsquedas vacías con etiquetas y ningún juego conocido desaparece por tener la ficha antigua.
- Negativas o riesgos: las búsquedas con etiquetas que no dan nada en IGDB gastan una petición de RAWG (cacheada 6 horas). Hasta que se refresquen, las fichas marcadas no tienen fecha de consulta. Con el refresco desactivado (`METADATA_REFRESH_ENABLED=false`) no se completan y se sigue preguntando fuera.
