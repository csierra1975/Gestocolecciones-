# 014. Validación de campos con estrategias por tipo de dato detrás de un puerto

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Los campos específicos de cada clase de ítem (ADR 004) y, más adelante, los campos personalizados se guardan en JSONB (ADR 003) y se validan en la aplicación. El dominio y los casos de uso no pueden depender de Zod (ADR 001), pero Zod es la herramienta de validación del resto del backend y de los contratos.

## Decisión

- Las definiciones (`CollectionTypeDefinition`, `ItemKindDefinition`, `FieldDefinition`) son datos puros del dominio de `type-system`, registrados en un `TypeRegistry` que comprueba su coherencia al arrancar.
- La validación es un puerto, `AttributesValidator`, que devuelve `Result` con los valores normalizados o un `ValidationError` con una incidencia por campo (`required`, `unknown_field`, o el código de Zod).
- El adaptador `ZodAttributesValidator` construye un esquema Zod estricto por lista de campos a partir de un `FieldTypeRegistry` de estrategias (`FieldTypeStrategy`), una por tipo de dato, y lo reutiliza.
- Otros módulos validan atributos con el caso de uso público `ValidateItemAttributes`, que además comprueba que la clase pertenece al tipo.
- El endpoint `GET /collection-types[/{typeId}]` publica las definiciones como DTO; las etiquetas son claves de traducción que resuelve el frontend.

## Alternativas

- Validar a mano en el dominio: duplicaría lo que Zod ya resuelve y obligaría a mantener dos validadores.
- Publicar JSON Schema en lugar de las definiciones: más genérico, pero el formulario dinámico necesita las claves de traducción y los tipos propios (plataforma, dinero).

## Consecuencias

- Positivas: añadir un tipo de dato es añadir una estrategia; añadir un tipo de colección es registrar una definición. El mismo motor servirá para los campos personalizados.
- Negativas: los códigos de error de Zod llegan al frontend tal cual para los campos; si se cambia de librería habrá que traducirlos.
