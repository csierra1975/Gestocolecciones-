# 085. Cartas Pokémon y Magic sobre la base común

- Estado: Propuesta
- Fecha: 2026-12-22

## Contexto

Es la segunda fase de la [ADR 084](084-tipos-de-coleccion-enchufables.md): el primer par de tipos cuya copia no se parece a una caja. Las cartas tienen su propia escala de estado, se distinguen por expansión y número, hay cientos con el mismo nombre y sus imágenes no se pueden recortar.

## Decisión

- **Dos tipos, `pokemon_cards` y `magic_cards`,** construidos con la misma función (`cardCollectionType`): campos y textos comunes, y cada juego solo añade sus acabados, sus campos y los datos de su ficha.
- **Una ficha es una carta de una expansión, con su número,** sin idioma. El idioma, el acabado, el estado y la gradación son de cada copia. El identificador es `{expansión}-{número}` en los dos proveedores.
- **Escala de estado de Cardmarket** (de `mint` a `poor`), declarada en la clase del tipo. El resto de tipos conserva la escala general. La gradación profesional (empresa y nota) se apunta en las clases que la admiten.
- **Proveedores: TCGdex para Pokémon y Scryfall para Magic,** sin clave. Se prefiere el idioma configurado (`CARDS_LANGUAGE`, español) y se cae al inglés. Se pueden apagar con `CARDS_SEARCH_ENABLED`.
- **La búsqueda va siempre al proveedor** (`catalogMatch: 'identifier'`): en el catálogo propio solo estarían las cartas que ya tiene alguien.
- **Agrupar por expansión** y mostrar expansión y número junto al nombre.
- **En los sets,** una entrada con ficha solo la cubre esa carta; una entrada de texto puede pedir la carta exacta («Pikachu 151 025»). El máximo de entradas pasa de 300 a 1.000.
- **Sin valor de mercado** (`marketEstimate: false`): la mediana mezclaría acabados y gradaciones que no son comparables. Llega en la fase de extras.
- **Sin migración.** La tabla `catalog_identifiers` de la ADR 084 no hace falta para las cartas; entra con los libros (ISBN).

## Alternativas

- **Un solo tipo «Cartas»:** descartado en la ADR 084.
- **Una ficha por idioma:** duplicaría el catálogo y partiría los sets.
- **Precios de Cardmarket o TCGplayer:** exigen acuerdo o clave; queda para más adelante.

## Consecuencias

- Positivas: añadir otro juego de cartas es una definición, un proveedor y sus textos.
- Negativas o riesgos: TCGdex no tiene imagen en ningún idioma de algunas cartas, que salen con una cubierta de color; hay servicios gratuitos de terceros de los que depende el alta asistida.
- Probado el 2026-12-22 contra Scryfall y TCGdex: búsqueda y ficha en español, con caída al inglés en las cartas antiguas. No se ha podido comprobar desde el entorno de desarrollo que carguen las imágenes de `assets.tcgdex.net`.
