# 052. Sets por completar con progreso

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Quien colecciona suele perseguir conjuntos (toda una saga, una serie de cartuchos) y quiere saber cuánto le falta. #58 pide definir sets y ver el progreso de completitud.

## Decisión

1. **Módulo `sets`**, privado: `GET` y `POST /me/sets`, `GET`, `PUT` y `DELETE /me/sets/{id}` (ajeno o inexistente es 404). Un set tiene nombre (hasta 80 caracteres), pertenece a **una colección propia** (404 `collection_not_found` si no existe o es de otra persona; la colección no cambia después) y una lista de hasta 300 entradas, cada una con título (hasta 120, texto plano sin enlaces, sin repetidos) y, opcionalmente, una ficha del catálogo. Hasta 50 sets por persona (409 `too_many_sets`). El `PUT` sustituye nombre y lista enteros. La lista va en una columna JSON: siempre se lee y se escribe entera.
2. **El progreso no se guarda, se calcula** al leer, comparando el set con los ítems de la colección. Una entrada se considera **conseguida** si hay un ítem **en propiedad** (no «lo quiero», «vendido», «prestado» ni «pedido») con la misma ficha de catálogo o con el **mismo título normalizado** (sin tildes, mayúsculas ni signos). Así no hay que mantener nada sincronizado: añadir o borrar un ítem cambia el progreso al instante. Se devuelve el total, los conseguidos y el porcentaje redondeado, y cada entrada con su `owned`.
3. **Sin acoplar módulos.** `sets` lee los ítems con el caso de uso `ListItems` que exporta `collections` (por páginas de 100, con tope de 10 000), a través de un puerto propio; no toca sus tablas. La migración 0034 declara las claves foráneas a `users` y a `collections` (`ON DELETE CASCADE`: borrar la colección borra sus sets).
4. **Interfaz** (`/sets`): lista con barra de progreso, ver la lista de entradas con ✓ y ○, crear (un título por línea) y editar. Al editar se conserva la ficha de catálogo de las entradas cuyo título no cambia.

## Consecuencias

- Comparar por título es aproximado: dos ediciones con el mismo título cuentan como la misma entrada; con ficha de catálogo es exacto.
- Cada lectura recorre los ítems de la colección: está pensado para colecciones personales (miles de ítems como mucho), no para listados masivos.
- Un set no se puede mover a otra colección: se crea de nuevo.
- Plantillas de sets predefinidas (por saga o plataforma) o el progreso en el resumen de la colección serían mejoras naturales.
