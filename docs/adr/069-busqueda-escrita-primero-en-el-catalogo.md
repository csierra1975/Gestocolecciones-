# 069. La búsqueda de juegos escrita a mano mira primero en nuestro catálogo

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Cada juego que alguien da de alta deja una ficha compartida en `catalog_entries` ([ADR 005](005-ficha-y-copia.md)); cada persona guarda solo su copia con sus datos propios. La identificación por foto ([ADR 065](065-identificar-juegos-por-foto-con-ocr-propio.md)) ya busca primero en esas fichas, pero la búsqueda por título escrita a mano y la identificación de la importación CSV seguían preguntando siempre a IGDB/RAWG, gastando su cuota en juegos que ya conocemos. La persona responsable del proyecto señaló que no tiene sentido ir fuera cada vez.

## Decisión

1. **`SearchGames` mira primero en el catálogo compartido.** Recibe el puerto `LocalGameCatalog` (el mismo de la foto) y busca ahí con el mismo parecido por trigramas y el mismo umbral alto (0,6). Si encuentra algo, responde con esas fichas sin llamar al proveedor; si no, sigue con la cadena de proveedores como hasta ahora. Afecta a `GET /metadata/search` y a la importación CSV, que usan este caso de uso.
2. **La respuesta dice de dónde salen los resultados.** `GameSearchResult` gana `source` (`catalog` o `provider`), igual que la identificación por foto. Sigue citando un solo proveedor de origen de los datos ([ADR 028](028-terminos-igdb-rawg.md)): el del resultado más parecido.
3. **Salida para buscar fuera.** El umbral alto evita la mayoría de falsos positivos, pero una ficha parecida puede tapar la que la persona busca (otra edición, un remake). `GET /metadata/search?skipCatalog=true` va directamente al proveedor, y la interfaz, cuando los resultados vienen del catálogo, lo dice y ofrece «Buscar fuera de nuestro catálogo».
4. La identificación por foto mira el catálogo con todos los títulos leídos antes de ir fuera, así que llama a `SearchGames` con `skipCatalog` para no repetir esas consultas.

## Alternativas

- Mezclar en una lista los resultados del catálogo y los del proveedor: seguiría gastando cuota en cada búsqueda, que es lo que se quiere evitar.
- Bajar el umbral para encontrar más en el catálogo con textos parciales: más falsos positivos que esconderían al juego correcto.

## Consecuencias

- Positivas: los juegos que ya tiene alguien se encuentran sin gastar cuota de IGDB/RAWG ni depender de que estén disponibles; la importación CSV de bibliotecas grandes consume mucha menos cuota.
- Negativas o riesgos: con textos cortos o parciales («zelda») el catálogo no suele llegar al umbral y la búsqueda sigue yendo fuera, que es lo deseado. Una búsqueda que encuentra algo en el catálogo puede necesitar un clic más para ver lo que hay fuera.
