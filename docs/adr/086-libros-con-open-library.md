# 086. Libros con Open Library sobre la base común

- Estado: Propuesta
- Fecha: 2026-12-22

## Contexto

Es la tercera fase de la [ADR 084](084-tipos-de-coleccion-enchufables.md). Un libro tiene muchas ediciones con el mismo título, pero casi todas llevan un ISBN, que además es el código de barras de la contracubierta.

## Decisión

- **Un tipo, `books`,** con una clase. Una ficha es una edición; la firma, la numeración, la sobrecubierta, la impresión y la lectura son de cada copia. Usa la escala de estado general.
- **Proveedor: Open Library,** sin clave, con el id de la edición (`OL37070014M`) y no el de la obra. Se puede apagar con `BOOKS_SEARCH_ENABLED`.
- **El ISBN se escribe o se escanea en el mismo buscador.** Se admite ISBN-10 y 13, con o sin guiones, y se comprueba el dígito de control. Si al escanear solo sale una edición, se elige sola.
- **Por título sale una edición de cada libro,** la que Open Library considera que encaja mejor con el idioma (`BOOKS_LANGUAGE`). Los filtros de editorial y año llevan a otra.
- **El catálogo propio solo responde a un ISBN** (`catalogMatch: 'identifier'`), con la tabla nueva `catalog_identifiers`. La ficha guarda sus identificadores al crearse y al refrescarse. No es única por valor: dos ediciones pueden compartir un ISBN.
- **`identifyBy`** entra en el contrato del tipo para que la interfaz sepa cuándo ofrecer el escáner.
- **El año es un dato de la ficha (`releaseYear`)** y no una fecha: Open Library da un texto libre y casi siempre solo el año. Los listados usan ese año cuando no hay fecha.
- **Se agrupa por el primer autor,** para que cada libro salga una sola vez.
- **Límite de peticiones:** una por segundo, o tres si se da un contacto en `BOOKS_CONTACT`. Traer una ficha puede costar dos, porque muchas ediciones no repiten los autores de la obra, así que se cuentan por ventanas de dos segundos.

## Alternativas

- **Google Books:** descartado en la ADR 084 por sus normas de marca.
- **Enseñar todas las ediciones de cada libro:** una petición más por resultado, con libros de más de cien ediciones. El ISBN y los filtros llegan antes.
- **El índice de códigos de barras (ADR 054):** aprende de lo que confirma la gente; con el ISBN no hace falta esperar.
- **Un índice sobre `data ->> 'isbn13'`** en vez de la tabla: valdría para el ISBN, pero no para varios identificadores por ficha.

## Consecuencias

- Positivas: con el libro en la mano, el alta es escanear y guardar. Otro tipo con identificador reutiliza la tabla.
- Negativas o riesgos: los datos de Open Library los edita cualquiera; hay ediciones sin portada, sin páginas o con el autor escrito de dos maneras, que quedan en dos grupos.
- Negativas o riesgos: el valor de mercado mezcla ejemplares firmados con normales de la misma edición.
- Las portadas redirigen a servidores de Internet Archive: el `img-src` admite `*.archive.org`.
- Migración `0046`, solo de añadir. Para revertirla basta con borrar la tabla, que se puede reconstruir desde las fichas.
