# 087. Juegos de mesa solo con alta manual

- Estado: Propuesta
- Fecha: 2026-12-22

## Contexto

Es la cuarta fase de la [ADR 084](084-tipos-de-coleccion-enchufables.md), que proponía BoardGameGeek como proveedor. Su API exige registrar la aplicación y esperar a que la aprueben. La persona responsable del proyecto decidió el 2026-12-22 empezar sin ninguna API: el juego lo da de alta quien lo tiene, y la fuente de datos se elegirá más adelante.

## Decisión

- **Un tipo, `boardgames`,** con una clase, `boardgame`, y la escala de estado general. Las expansiones que se tienen son una lista de textos del juego; una expansión suelta se puede dar de alta como un juego más.
- **El tipo no declara `work`.** La base común ya lo entiende: el alta no enseña buscador, `GET /metadata/types/boardgames/...` responde `metadata.type_unsupported` y ningún ítem tiene ficha.
- **Jugadores, duración, edad y editorial van en la copia** (`minPlayers`, `maxPlayers`, `playingTime`, `minAge`, `publisher`), porque sin ficha no hay otro sitio. Todos los campos son opcionales salvo los comunes (título, situación y cantidad).
- **Sin valor de mercado** (`marketEstimate: false`): la estimación compara copias de la misma ficha.
- **Sin orden ni grupo por año:** el año sale de la ficha, así que la interfaz deja de ofrecerlo en los tipos que no la tienen.

### Cómo se añadirá una fuente de búsqueda

1. Declarar `work` en la definición, con los datos del juego en `facts` **con las mismas claves que en la copia**, y sus textos en `facts` y `search`.
2. Escribir el adaptador y su `ProviderDescriptor`, con su atribución en `METADATA_PROVIDERS` y sus dominios de imágenes en nginx.
3. Al elegir un juego, copiar en el formulario los `facts` cuya clave coincida con un campo de la copia. Es lo único que hoy no hace la base común.
4. Quitar `marketEstimate: false` si las copias resultan comparables.

Los ítems dados de alta a mano siguen valiendo igual, sin migración: no tienen ficha, como los manuales de los demás tipos.

## Alternativas

- **Esperar a BoardGameGeek:** retrasa algo que se puede usar ya y depende de la aprobación de un tercero.
- **Declarar `work` sin proveedor:** enseñaría un buscador que siempre falla.
- **Crear una ficha con lo que escribe cada persona:** el catálogo es común a todo el mundo, y haría falta decidir quién corrige los datos y cómo se juntan los duplicados.

## Consecuencias

- Positivas: ni claves, ni registro, ni condiciones de terceros, ni migración.
- Negativas o riesgos: hay que escribir los datos de cada juego, y dos personas con el mismo juego no quedan relacionadas: ni valor de mercado, ni avisos del tablón por ficha.
- Negativas o riesgos: no se comprueba que el mínimo de jugadores no supere al máximo, porque los campos se validan de uno en uno.
- Las vistas de tarjetas y portadas enseñan la cubierta de color con el título, también si el juego tiene fotos propias.
