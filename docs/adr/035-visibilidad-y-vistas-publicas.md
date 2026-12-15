# 035. Visibilidad de colecciones, ítems y campos, con vistas públicas de lista blanca

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Con los perfiles (ADR 034) llega el momento de compartir colecciones (#37). Una colección guarda datos que nadie más debe ver: lo que costó cada juego y dónde se compró, cuándo se adquirió, números de serie de consolas y cartuchos, o campos propios con importes. El riesgo principal es el IDOR y la fuga de un campo nuevo que nadie decidió publicar.

## Decisión

1. **Tres niveles por colección**: `private` (por defecto, solo su dueña), `unlisted` (quien tenga el enlace; no sale en el perfil ni en el portal) y `public` (cualquiera, también sin cuenta; sale en el perfil y, en la fase siguiente, en el portal). Se cambia con el `PATCH` de la colección. `published_at` guarda la primera vez que pasó a pública, para ordenar el perfil y el portal.
2. **Ítems ocultos**: un ítem hereda la visibilidad de su colección, pero su dueña puede ocultarlo (`hidden`). Un ítem oculto no sale en el listado ni en el detalle públicos, ni cuenta en los contadores.
3. **Campos**: cada campo propio tiene `public`. Los de tipo importe son privados por defecto y el resto públicos; los campos guardados antes de este cambio toman ese valor por defecto al leerse. Los campos del tipo que identifican la unidad concreta (`serialCode`, `serialNumber`) se marcan `private` en la definición del tipo y no salen nunca.
4. **Lista blanca en el dominio y DTO propios**: las vistas públicas no reutilizan los DTO del dueño. `sharedItemView` (dominio de collections) proyecta el ítem quedándose solo con los campos del tipo no privados y los campos propios públicos, y sin precio, lugar ni fecha de compra. Después, el mapper de `showcase` construye `PublicItem` y `PublicCollection` campo a campo. Un dato nuevo no sale al público sin añadirlo en los dos sitios.
5. **Módulo `showcase`** para los endpoints públicos (sin token): `GET /profiles/{handle}/collections`, `GET /public/collections/{id}`, `.../items` y `.../items/{itemId}`. Solo lee, a través de casos de uso que exportan collections y profiles, y no tiene tablas. Así profiles y collections no dependen entre sí.
6. **Lecturas sin propietario acotadas**: las únicas consultas de collections que no filtran por `owner_id` son `findShared`, `listPublicByOwner`, `findVisible` y `countVisible`, y todas filtran por visibilidad u ocultación. Una colección privada responde igual que una que no existe: 404.
7. **Datos de referencia públicos**: el catálogo de plataformas y los esquemas de los tipos (`GET /platforms`, `GET /collection-types`) pasan a ser públicos, porque las páginas públicas los necesitan para pintar etiquetas y no contienen datos de nadie.
8. **Test de privacidad**: un e2e recorre todos los endpoints públicos con datos sensibles sembrados y comprueba que ninguno aparece en las respuestas, y falla si se añade un endpoint público que no recorre.

## Consecuencias

- El feed y el portal (#39) se alimentan solo de colecciones públicas e ítems no ocultos, con las mismas proyecciones.
- Volver una colección a privada la retira al instante de las vistas públicas; `published_at` se conserva.
- Índice parcial `collections_public_idx` (`owner_id`, `published_at`) solo sobre las públicas.
