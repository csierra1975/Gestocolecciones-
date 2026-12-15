# 030. Campos propios por colección: definición en JSONB con claves estables

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Cada persona guarda datos distintos de sus ítems: horas jugadas, dónde está en la estantería, a quién se lo prestó, una lista propia de opciones. El tipo de colección (ADR del sistema de tipos) define los campos comunes a todo el mundo y se traduce con claves; lo que pide #29 es que cada colección pueda añadir los suyos, escritos por la persona y en su idioma.

## Decisión

1. **La definición vive en la colección**, en una columna `custom_fields` JSONB (lista ordenada). Los valores viven en el ítem, en la columna `custom_values` JSONB que ya existía. No hay tablas EAV ni columnas por campo.
2. **Mismos tipos y validador que los campos del tipo**: texto, texto largo, número, importe, fecha, sí/no, lista de opciones (una o varias), enlace y valoración. El backend convierte cada campo propio en una `FieldDefinition` y valida los valores con el mismo validador de atributos del sistema de tipos (`ValidateFieldValues`), así que las reglas son idénticas.
3. **Claves estables generadas por el servidor** (`cf_xxxxxxxx` para campos, `o_xxxxxxxx` para opciones). La etiqueta se puede cambiar sin tocar los valores guardados; las claves y el tipo de dato de un campo guardado son inmutables (cambiar el tipo invalidaría los valores existentes).
4. **Se edita la lista completa** con `PUT /collections/:id/custom-fields` e `If-Match` (bloqueo optimista con la versión de la colección). Límites: 30 campos, 50 opciones, etiquetas de hasta 60 caracteres y sin repetir (sin distinguir mayúsculas).
5. **Borrar un campo no reescribe los ítems**: sus valores quedan en el JSONB pero no se muestran, y se descartan la siguiente vez que se edita el ítem. Una opción borrada deja valores que fallan la validación al editar ese ítem, y la persona elige otra.
6. **Plantillas del tipo**: el tipo publica `customFieldTemplates` (con claves de traducción). La interfaz las ofrece como sugerencias y, al elegir una, crea un campo nuevo con la etiqueta ya traducida: desde ese momento es de la persona.
7. **Etiquetas literales en el formulario dinámico**: `DynamicFormLookups.literalLabels` hace que el mismo componente pinte texto de la persona en vez de claves de traducción.

## Alternativas descartadas

- **Tabla de definiciones y tabla de valores (EAV)**: más joins y migraciones para datos que siempre se leen junto a la colección o al ítem.
- **Claves derivadas de la etiqueta**: renombrar un campo obligaría a migrar los valores de todos los ítems.
- **Endpoints por campo (POST/PATCH/DELETE)**: complica el orden y la concurrencia; la lista es pequeña y se edita en una sola pantalla.

## Consecuencias

- Los filtros por campos propios (#30) usan el prefijo `cf.` en la URL (`cf.<clave>=<valor>`), validan la clave y el valor contra la definición de la colección y consultan `custom_values` por contención JSONB (`@>`, con el índice GIN), siempre con parámetros. Comparten con `attr.` el límite de 10 filtros. El importe y el texto largo no se filtran.
- Un ítem puede arrastrar valores huérfanos de campos borrados hasta su siguiente edición; la interfaz solo muestra los de campos definidos.
