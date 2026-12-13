# 005. Separar la ficha de la obra (CatalogEntry) de la copia (Item)

- Estado: Propuesta
- Fecha: 2026-12-13

## Contexto

Muchos usuarios tienen el mismo juego; los metadatos vienen de proveedores externos con cuota limitada.

## Decisión

`CatalogEntry` guarda los metadatos compartidos de la obra; `Item` guarda los datos de la copia del usuario y referencia opcionalmente la ficha. Las ediciones del usuario se guardan como overrides en su ítem.

## Alternativas

- Copiar los metadatos en cada ítem: duplicación y más llamadas a proveedores.

## Consecuencias

- Positivas: menos llamadas externas y datos coherentes.
- Negativas: hay que resolver overrides al mostrar un ítem.
