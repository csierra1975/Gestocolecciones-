# 004. Tipos de colección como definiciones en código y versionadas

- Estado: Propuesta
- Fecha: 2026-12-13

## Contexto

La app debe admitir nuevos tipos de colección (películas, libros…) sin tocar el núcleo (RNF-02).

## Decisión

Cada tipo es una definición declarativa y versionada (`CollectionTypeDefinition`, `ItemKindDefinition`, `FieldDefinition`) registrada en un `TypeRegistry`. No se guardan en BD en el MVP.

## Alternativas

- Tipos editables por el usuario en BD: posible en el futuro, innecesario ahora.

## Consecuencias

- Positivas: añadir un tipo es registrar una definición; el esquema se versiona con el código.
- Negativas: crear un tipo nuevo requiere un despliegue.
