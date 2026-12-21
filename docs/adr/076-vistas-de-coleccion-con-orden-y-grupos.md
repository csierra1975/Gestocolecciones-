# 076. Vistas de colección con orden y grupos calculados en el dominio

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

La colección solo se veía como lista, ordenada por fecha o título. Se piden tarjetas con portada y una cuadrícula de portadas, y ordenar y agrupar por plataforma, año, estado o valor. La portada, el año y el nombre de la plataforma son del módulo `catalog`; el valor puede estar en varias monedas y se convierte con `exchange-rates`. El listado va paginado por cursor, así que ni el navegador puede agrupar (solo tiene una página) ni el repositorio de ítems puede ordenar por esos datos sin leer tablas de otros módulos.

## Decisión

1. **Orden y grupos en el dominio de `collections`** (`arrangeItems`). Para esos criterios, el caso de uso `BrowseItems` lee un esquema ligero de todos los ítems que cumplen los filtros (`ItemReader.outline`: id, título, estado, plataforma, ficha, precio y fechas), lo completa con los casos de uso públicos de los otros módulos y lo coloca en memoria. Solo se traen completos los ítems de la página. Por fecha o título y sin grupo sigue paginando la base de datos.
2. **Cursor** con el valor de grupo y de orden del último ítem, además de su id: si se borra ese ítem entre páginas, la siguiente sigue en su sitio. Uno que no se puede leer en el orden pedido da 400 `invalid_cursor`.
3. **Contrato**: `GET /collections/{id}/items` admite `group` y más valores de `sort`. Cada ítem lleva `work` (portada, año y proveedor) y `group`; la página lleva `groups`, con todos los grupos y su total. Lo que no tiene el dato va al final en los dos sentidos.
4. **El valor es el precio de compra por unidad** en la moneda de la colección, agrupado por tramos. El valor de mercado (ADR 062) no se usa: es una estimación que falta en la mayoría de los ítems.
5. **Preferencias en el navegador** (`localStorage`, clave `gc.collection-view`): vista, datos de la tarjeta, orden y grupo, comunes a todas las colecciones. No son datos sensibles y suelen querer ser distintas en el móvil y en el ordenador. Sin elección previa, tarjetas por debajo de 600 px y lista en el resto.
6. **Atribución** (ADR 028): las vistas con portadas o años citan a cada proveedor con un enlace. Las portadas se cargan de su CDN; si faltan o fallan, sale una cubierta de color con el título.

## Alternativas

- Unir `items` con `catalog_entries` y `platforms` en SQL: pagina en la base de datos, pero rompe la frontera entre módulos y no resuelve la conversión de moneda.
- Copiar portada, año y plataforma en cada ítem: consultas simples, a cambio de datos duplicados que hay que refrescar con la ficha (contra el ADR 005).
- Agrupar en el navegador: con paginación, los grupos saldrían incompletos y sin totales.
- Guardar las preferencias en la cuenta: las sincroniza, pero obliga a separar móvil y ordenador y añade una tabla para algo que se elige en un toque.

## Consecuencias

- Positivas: las reglas de orden y grupo se prueban sin base de datos, los totales son exactos y no hace falta migración.
- Negativas o riesgos: cada página de un listado agrupado lee el esquema de la colección entera. Con miles de ítems es asumible; con decenas de miles habría que guardar el orden en una proyección.
- Las preferencias no se comparten entre dispositivos.
