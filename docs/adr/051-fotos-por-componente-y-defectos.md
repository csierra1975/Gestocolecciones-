# 051. Fotos por componente y marcado de defectos

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El estado de conservación de un ítem ya tiene componentes (caja, manual, cartucho…) y defectos (ADR 014), y el ítem ya tiene fotos (ADR 031). #57 pide documentar el estado con fotos: asociar cada foto a un componente y marcar los defectos que se ven en ella.

## Decisión

1. **Dos datos nuevos en cada foto**: `component` (una clave o `null` si es una foto general) y `defects` (lista de claves, hasta 10, sin repetir). Son las mismas claves que usa el estado de conservación de la clase del ítem.
2. **`PATCH /collections/{c}/items/{i}/photos/{photoId}`** con `{ component, defects }` **sustituye** lo anterior (`null` y `[]` la dejan como foto general). La subida no cambia: se marca después, en un segundo paso. Solo la dueña del ítem; foto o ítem ajenos son 404.
3. **Validación**: el servidor comprueba la **forma** de las claves (minúsculas, números y guiones bajos, hasta 40 caracteres) y los límites, no que existan en la clase del ítem: ese catálogo lo resuelve `collections` al editar un ítem y no se guarda con él, y duplicarlo en `media` o acoplar ambos módulos pesa más que el beneficio. La interfaz solo ofrece las opciones de la clase del ítem. Una clave desconocida es inofensiva: se muestra tal cual.
4. **Migración 0033**: dos columnas en `item_photos` (`component` nulo, `defects` `text[]` con `'{}'` por defecto); las fotos existentes quedan como generales.
5. **Interfaz**: cada foto tiene un botón para marcarla (componente y casillas de defectos) y, si está marcada, un pie con el componente y los defectos. La foto sigue siendo privada del ítem: no se enseñan en vistas públicas.

## Consecuencias

- Las marcas de una foto no se enlazan con el informe de estado: marcar un defecto en una foto no lo añade al informe, ni al revés.
- Cambiar la clase del ítem no limpia marcas antiguas.
- Mostrar las fotos marcadas en la vista pública del ítem, o filtrarlas por componente, sería el siguiente paso.
