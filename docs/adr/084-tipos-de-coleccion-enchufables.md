# 084. Tipos de colección enchufables: un modelo común y solo lo que cambia en cada tipo

- Estado: Propuesta
- Fecha: 2026-12-21

## Contexto

Hoy hay dos tipos de colección, videojuegos y películas ([ADR 070](070-peliculas-con-tmdb.md)), y se quieren cuatro más: cartas Pokémon, cartas Magic, libros y juegos de mesa. La idea de partida es reutilizar los contratos comunes y añadir solo lo que cambia en cada tipo.

Las películas demostraron que el **modelo de datos** ya generaliza: entraron sin migración. También demostraron que el **código** no lo hace del todo. El PR #177 cambió 86 ficheros y añadió unas 4.500 líneas (parte de ellas generadas o de tests), porque hubo que crear una versión «de películas» de la consulta, la búsqueda, el detalle, el catálogo local, los endpoints, el store y el buscador. Repetirlo cuatro veces multiplicaría por cuatro el código casi igual.

### Qué es común y qué es específico hoy

| Pieza                                                   | Situación                                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `items` y `catalog_entries`                             | **Común.** Lo específico va en JSONB (`attributes`, `data`). La única columna propia de un tipo es `platform_id`, que admite nulos |
| `TypeRegistry`, validación y formulario dinámico        | **Común.** Un tipo nuevo es una definición                                                                                         |
| Estado de conservación                                  | **Casi común.** Componentes y defectos por clase, y gradación profesional (empresa y nota). La escala de siete notas es fija       |
| Caché, límites, reintentos y circuit breaker            | **Común.** Decoradores genéricos sobre `MetadataProvider`                                                                          |
| `GetWorkSnapshot` y refresco                            | **Común**, con una función de adaptación casi idéntica por tipo                                                                    |
| Consulta, búsqueda, detalle y catálogo local            | **Duplicado** entre juegos y películas                                                                                             |
| Contratos y endpoints de `metadata`                     | **Duplicado**: `gameCandidate` y `movieCandidate`, `/metadata/search` y `/metadata/movies/search`                                  |
| Ficha (`catalogEntrySchema`)                            | **Mezcla**: un campo fijo por cada dato de cada tipo (`developers`, `directors`, `runtimeMinutes`…)                                |
| `ITEM_SOURCES`                                          | **Lista cerrada** de proveedores, en el dominio y en el contrato                                                                   |
| Buscador y alta en el frontend                          | **Duplicado**, con condiciones por tipo (`ASSISTED_KINDS`, `=== 'movies'`)                                                         |
| Vistas                                                  | **Casi común.** Solo la plataforma es un dato opcional; portada fija de 3:4 con recorte                                            |
| Códigos de barras, importación identificada, foto y voz | **Solo videojuegos**                                                                                                               |
| Sets y valor de mercado                                 | **Comunes**, pero comparan por título o por plataforma, y eso no basta para cartas (ver más abajo)                                 |

## Decisión

### 1. Un modelo común, sin tablas por tipo

Se mantienen `items` y `catalog_entries` con lo específico en JSONB validado. Filtros, vistas, préstamos, intercambios, acuerdos, exportación y perfiles públicos siguen funcionando para los tipos nuevos sin conocerlos.

### 2. Cada tipo declara también su obra

`CollectionTypeDefinition` describe hoy la copia. Se amplía con la obra y con lo que la interfaz necesita para tratarla sin condiciones por tipo:

```ts
interface WorkDefinition {
  /** Clase de ítem que tiene ficha: 'card', 'book', 'boardgame'... */
  readonly kind: string;
  /** Datos propios de la ficha, con las mismas FieldDefinition que la copia. */
  readonly facts: readonly FieldDefinition[];
  /** Filtros del buscador, además del texto: año, expansión, número, ISBN... */
  readonly searchFilters: readonly FieldDefinition[];
  /** Cuándo basta con el catálogo propio (punto 4). */
  readonly catalogMatch: 'title' | 'identifier';
  /** Datos de la ficha por los que se puede agrupar: expansión, autor... */
  readonly groupings: readonly string[];
  /** Proporción de la portada y si se puede recortar. */
  readonly cover: { readonly ratio: string; readonly crop: boolean };
  /** Formas de identificar que ofrece la interfaz. */
  readonly identifyBy: readonly ('barcode' | 'photo' | 'voice')[];
}
```

`GET /collection-types` lo publica, así que el frontend pinta el buscador, la ficha y las vistas a partir de datos.

### 3. Un contrato único de obra y proveedores enchufables

- `WorkCandidate`: `provider`, `externalId`, `title`, `subtitle`, `releaseYear`, `coverUrl`, `sourceUrl` y `facts`. `subtitle` es lo que distingue dos resultados con el mismo título: «Escarlata y Púrpura 151 · 025/165», «Minotauro, 2002».
- `WorkDetails`: lo anterior más `summary`, `releaseDate` e `identifiers`. `facts` se valida contra la definición del tipo, con el mismo motor que `attributes` ([ADR 014](014-validacion-de-campos-por-estrategias.md)).
- Un solo `SearchWorks` y un solo `GetWorkDetails`, con `GET /metadata/types/{typeId}/search` y `GET /metadata/types/{typeId}/works/{provider}/{externalId}`.
- Cada proveedor es un `ProviderDescriptor`: id, nombre, página, texto de atribución, tipo de colección, orden de preferencia, límites, dominios de la API y de las imágenes, y una fábrica que devuelve `null` si falta su configuración. Un registro monta los decoradores, la cadena de respaldo y las fuentes de refresco.
- `ItemSource` deja de ser una lista cerrada: es `manual` o el id de un proveedor registrado.
- La ficha pasa a llevar `facts`. Los campos actuales de `catalogEntrySchema` se mantienen durante la transición.

Con esto, un tipo nuevo es **una definición, un adaptador de proveedor, sus traducciones y sus tests**.

Las películas se pasan a este camino en la primera fase, como prueba de que sirve. Los videojuegos conservan su búsqueda propia (plataformas, etiquetas, foto y voz) detrás del mismo registro, y solo se simplifican si compensa.

### 4. El catálogo propio primero, pero según el tipo

La regla del [ADR 069](069-busqueda-escrita-primero-en-el-catalogo.md) (si hay un título parecido en el catálogo, no se pregunta fuera) **falla con las cartas**: en cuanto alguien tuviera un Pikachu, buscar «Pikachu» enseñaría solo ese y escondería los demás. Con los libros pasa lo mismo entre ediciones.

- `catalogMatch: 'title'` (juegos, películas, juegos de mesa): como hasta ahora.
- `catalogMatch: 'identifier'` (cartas, libros): el catálogo solo responde si coincide un identificador exacto (expansión y número, o ISBN). Buscando por texto se pregunta al proveedor, con su caché.

### 5. Qué es una ficha en cada tipo

La ficha es lo que comparten las copias idénticas, no la obra en abstracto:

| Tipo           | Una ficha es…                          | Va en la copia                                         |
| -------------- | -------------------------------------- | ------------------------------------------------------ |
| Cartas         | una carta de una expansión, con número | idioma, acabado, primera edición, estado y gradación   |
| Libros         | una edición (un ISBN)                  | firma, ejemplar numerado, sobrecubierta, lectura       |
| Juegos de mesa | el juego                               | edición, idioma, completo, fundas, expansiones propias |

### 6. Campos de cada tipo

Pokémon y Magic son **dos tipos** (`pokemon_cards` y `magic_cards`) que comparten un constructor de campos de carta. Cambian el proveedor, los acabados y las expansiones. Otros juegos de cartas (Yu-Gi-Oh!, One Piece) reutilizarían el mismo constructor.

| Tipo           | Copia (`attributes`)                                                                                                     | Ficha (`facts`)                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Cartas (común) | `language`, `finish`, `signed`, `altered`, `certificateNumber` (privado)                                                 | `setName`, `setCode`, `collectorNumber`, `rarity`, `artist`                  |
| Pokémon        | acabados `normal`, `holo` y `reverse`; `firstEdition`, `stamp`                                                           | `cardCategory`, `pokemonTypes`, `hp`                                         |
| Magic          | acabados `nonfoil`, `foil` y `etched`                                                                                    | `manaCost`, `typeLine`, `colors`                                             |
| Libros         | `format` (tapa dura, blanda, bolsillo, digital), `edition`, `printing`, `signed`, `numbered`, `dustJacket`, `readStatus` | `authors`, `publisher`, `isbn13`, `pageCount`, `language`, `series`          |
| Juegos de mesa | `edition`, `language`, `completeness`, `sleeved`, `ownedExpansions`, `barcode`, `playStatus`                             | `designers`, `publishers`, `players`, `playingTime`, `minAge`, `isExpansion` |

La empresa y la nota de gradación (PSA, BGS…) **ya existen** en el estado de conservación y se reutilizan. Lo que falta es la escala: en cartas se habla de Mint, Near Mint o Played, y no de «para piezas». Cada clase podrá declarar su propia escala; sin ella, vale la actual.

### 7. Proveedores

Condiciones consultadas el 2026-12-21. Las marcadas con (*) no se han podido leer en la página oficial.

| Tipo           | Propuesta                                                    | Condiciones                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Magic          | [Scryfall](https://scryfall.com/docs/api)                    | Gratis y sin clave. [2 búsquedas por segundo](https://scryfall.com/docs/api/rate-limits), caché de al menos 24 h, `User-Agent` y `Accept` propios. No se puede cobrar por el acceso a sus datos, ni recortar o deformar las cartas ni tapar el artista y el copyright |
| Pokémon        | [TCGdex](https://tcgdex.dev/faq)                             | Gratis y sin clave. Base de datos [abierta con licencia MIT](https://github.com/tcgdex/cards-database) y que se puede alojar. Admite español. Sin límite publicado: pide moderación y caché. No dice nada del uso comercial                                           |
| Libros         | [Open Library](https://openlibrary.org/developers/api)       | Gratis y sin clave. 1 petición por segundo, o 3 si la app se identifica con un contacto. No admite descargas masivas ni ser el motor de un servicio comercial con mucho tráfico                                                                                       |
| Juegos de mesa | [BoardGameGeek](https://boardgamegeek.com/xmlapi/termsofuse) | Gratis solo para uso no comercial. Exige [registrar la aplicación, que la aprueben y usar un token](https://boardgamegeek.com/using_the_xml_api) (*), y enseñar el logo «Powered by BGG» enlazado. No se pueden modificar sus datos ni usarlos para entrenar IA       |

Descartados o en reserva:

- **Pokémon TCG API** (pokemontcg.io): [está retirada](https://docs.pokemontcg.io/). No admite registros nuevos y las claves existentes dejan de funcionar el 1 de marzo de 2027. Su sucesora, Scrydex, es de pago según [una comparativa de un competidor](https://pokewallet.io/blog/pokemon-tcg-api-comparison-pokewallet-tcgdex-pokemontcgio).
- **Google Books**: serviría de respaldo para libros, pero sus [normas de marca](https://developers.google.com/books/branding) prohíben mezclar o reordenar sus resultados con los de otros. Solo se añadiría si la cobertura de Open Library en español resulta insuficiente.

Como con IGDB ([ADR 028](028-terminos-igdb-rawg.md)) y TMDB, **monetizar la app obliga a revisar estas condiciones antes**; con BoardGameGeek hace falta otra licencia.

### 8. Lo que las cartas obligan a corregir

- **Sets**: hoy una entrada cuenta como conseguida si coincide la ficha **o el título**. Dos cartas distintas pueden llamarse igual, así que con ficha solo debe contar la ficha. El máximo de 300 entradas se queda corto para algunas expansiones. Después se podrá crear el set de una expansión entera con un botón.
- **Valor de mercado**: la mediana mezclaría cartas normales con brillantes y con gradadas. La estimación queda **desactivada para cartas** hasta que distinga acabado y gradación. Los precios que dan los proveedores no se enseñan sin revisar su licencia ([ADR 062](062-valor-de-mercado-con-instantaneas-semanales.md)).
- **Imágenes**: proporción de 63:88 y sin recorte. Los dominios de imágenes de cada proveedor deben estar en el `img-src` de nginx. Una prueba comprobará que coinciden con el registro: hoy falta `image.tmdb.org`, así que la configuración de producción bloquea los pósteres de las películas.
- **Identificadores**: el segmento de ruta admite letras, números y guiones, y TCGdex usa también puntos (`sv03.5`). Hay que ampliarlo de forma acotada.

### 9. Foto, voz y código de barras

- **Código de barras**: el ISBN-13 es un EAN-13, así que el escáner actual sirve para libros y pregunta directamente a Open Library, sin esperar a que alguien lo identifique. En juegos de mesa se usa el índice propio. El índice debe comprobar que la ficha es del tipo de la colección.
- **Foto**: en cartas se puede leer el nombre y el número con el OCR propio ([ADR 065](065-identificar-juegos-por-foto-con-ocr-propio.md)). Va al final, tras medir el acierto con fotos reales.
- **Voz**: el título sirve para cualquier tipo; las pistas sobre la copia se añaden tipo a tipo.

## Impacto en migraciones

| Cambio                                                                                                                                   | Migración                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Tipos, campos, proveedores y escalas de estado nuevos                                                                                    | Ninguna                                           |
| Tabla `catalog_identifiers` (ficha, esquema, valor) con índice por esquema y valor, sin unicidad: dos ediciones pueden compartir un ISBN | Una, solo de añadir                               |
| Copiar `facts` en las fichas de juegos y películas                                                                                       | Ninguna: se leen de las claves actuales de `data` |
| Valor de mercado por acabado y gradación                                                                                                 | Una, cuando se aborde                             |

Ningún dato existente se mueve ni se borra.

## Fases

Cada fase se entrega y se puede usar por separado. Cada tipo termina con su definición, su proveedor, las traducciones y los tests.

1. **Base común.** Contrato de obra, registro de proveedores, endpoints, buscador y ficha genéricos. Las películas pasan a usarlos y se corrige el `img-src`. No cambia nada más a la vista.
2. **Cartas Pokémon y Magic.** Escala de estado propia, identificadores, vistas sin recorte, agrupar por expansión y sets por ficha.
3. **Libros.** Alta escaneando el ISBN y agrupar por autor.
4. **Juegos de mesa.** El alta manual no depende de nadie; el buscador necesita la aprobación de BoardGameGeek, que conviene pedir desde la fase 1.
5. **Extras.** Foto de cartas, voz para todos los tipos, importación CSV identificada, set de una expansión entera y valor de mercado de cartas.

Las fases 2, 3 y 4 solo dependen de la primera. El 2026-12-21 la persona responsable del proyecto decidió empezar por las cartas Pokémon y Magic, que además son el caso más exigente y ponen a prueba el diseño.

### Cómo ha quedado la fase 1

La base común está implementada con las películas. Se aparta de lo descrito arriba en esto:

- **La atribución** (nombre, página y aviso legal) está en `METADATA_PROVIDERS`, en `packages/contracts`, y no en el descriptor: la necesitan el backend y la interfaz. Una prueba comprueba que todo proveedor registrado la tiene.
- **El subtítulo** no lo escribe cada proveedor: el tipo declara en `subtitleFacts` qué datos distinguen la obra y se compone en un solo sitio, también para las fichas del catálogo.
- **`groupings`, `identifyBy`, `identifiers`** y los puntos en los identificadores no se han añadido: nadie los usaría todavía. Entran con la fase que los necesite.
- **Los endpoints de películas** (`/metadata/movies/...`) se han retirado. Solo los usaba la web, que se despliega a la vez.
- **Los videojuegos** se declaran y se montan como los demás proveedores, y comparten la lista de resultados y la ficha; su búsqueda y sus endpoints siguen siendo propios.

La fase 2 (cartas) se describe en la [ADR 085](085-cartas-pokemon-y-magic.md); la fase 3 (libros), en la [ADR 086](086-libros-con-open-library.md), y la fase 4 (juegos de mesa), en la [ADR 087](087-juegos-de-mesa-con-alta-manual.md), que de momento solo tiene alta manual.

## Alternativas

- **Tablas por tipo** (`card_items`, `book_items`…): dan columnas tipadas y restricciones en la base de datos, pero cada tipo exige migración, repositorio y uniones propias, y los módulos que hoy tratan cualquier ítem tendrían que conocerlos todos.
- **Repetir lo hecho con las películas**: es lo más rápido para un tipo, pero deja seis copias parecidas del buscador, los contratos y los endpoints.
- **Un solo tipo «Cartas»** para Pokémon y Magic: permite mezclarlas en una colección, a cambio de campos y filtros que dependen del juego elegido.
- **Tipos creados por cada persona**: los campos personalizados ([ADR 030](030-campos-propios-por-coleccion.md)) ya cubren parte, y sin proveedor no hay buscador.

## Consecuencias

- Positivas: añadir un tipo deja de tocar el alta, los endpoints y las vistas; los datos actuales no se mueven; la atribución y los límites se declaran en un solo sitio.
- Negativas o riesgos: la fase 1 cambia código que funciona sin aportar nada visible. `facts` es menos estricto en el cliente que un contrato con campos fijos; se compensa validándolo en el backend con la definición del tipo.
- Negativas o riesgos: se depende de servicios gratuitos de terceros. Si uno falla o cambia sus condiciones, ese tipo se queda con el alta manual y las fichas ya guardadas.
- Probado el 2026-12-21 con Scryfall: hay impresiones en español en las cinco expansiones modernas miradas (por ejemplo, 341 de 397 en `blb` y 480 de 771 en `fdn`, contando variantes), y ninguna en Alpha. El alta debe ofrecer la carta en inglés cuando no exista en español.
- Probado el 2026-12-21 con Open Library: encontró 10 de 12 ISBN de ediciones españolas; de 8 en los que se miró la portada, 6 la tenían. Varias peticiones se cortaron y salieron al reintentar, así que los reintentos son necesarios. La muestra es pequeña.
- Probado el 2026-12-22 con TCGdex: hay datos en español, con cartas antiguas sin imagen en español, y las imágenes salen de `assets.tcgdex.net`.
