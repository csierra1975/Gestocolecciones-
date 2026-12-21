# 071. Escrituras concurrentes sin actualizaciones perdidas

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Una auditoría de concurrencia del backend (varias personas, o varias pestañas y procesos, escribiendo a la vez) confirmó que lo principal ya estaba cubierto: colecciones, ítems, intercambios y anuncios usan bloqueo optimista con `version` (`UPDATE … WHERE version = anterior`, 409 si alguien se adelantó); las reglas de unicidad viven en índices únicos (un préstamo activo por ítem, una propuesta abierta por pareja de ítems, una conversación por pareja de personas); los tokens, sesiones y códigos de un solo uso se consumen con `UPDATE … WHERE` condicional; y la bandeja de salida reclama con `FOR UPDATE SKIP LOCKED`.

Quedaban sitios que leían un agregado, lo cambiaban en memoria y lo guardaban **entero**, sin condición. Si otra petición escribía entre la lectura y el guardado, uno de los dos cambios se perdía:

- **Préstamos.** La pasada de avisos leía un préstamo vencido y lo guardaba entero al anotar el aviso. Si la dueña lo devolvía en ese intervalo, el aviso escribía `returned_at = null` y el préstamo **volvía a estar activo**. Además, dos préstamos simultáneos del mismo ítem chocaban con el índice único y respondían 500 en vez de 409.
- **Intercambios.** Al completarse, si alguien cancelaba a la vez, se borraban las copias pero los dos originales **se quedaban como vendidos**. Lo mismo ocurría con el primer original si fallaba la segunda entrega (el «límite conocido» del ADR 044).
- **Cuentas.** `UserRepository.save` hacía un upsert de la fila completa. Un cambio de rol simultáneo a un restablecimiento de contraseña (o a una verificación de email) se pisaban: podía **revertirse una retirada de rol de moderación** o perderse la contraseña nueva.
- **Mensajes.** Enviar y marcar como leído reescribían las dos marcas de lectura de la conversación: leer mientras la otra persona escribía podía devolver una conversación a «sin leer», y dos mensajes casi simultáneos podían dejar como último el más antiguo.
- **Actividad.** Dos altas simultáneas que se agrupaban en la misma entrada del portal sumaban una sola.

## Decisión

Toda escritura que parte de una lectura previa se guarda de una de estas tres formas; nunca como «escribe la fila entera con lo que leí»:

1. **Condicionada (bloqueo optimista o de estado).** `UPDATE … WHERE` con la condición que hacía válida la lectura, y el repositorio devuelve si escribió. Es lo que ya hacían ítems, colecciones, intercambios y anuncios. Ahora también:
   - Préstamos: el puerto cambia `save` por `saveReturn` (`WHERE returned_at IS NULL`) y `saveReminder` (`WHERE returned_at IS NULL AND reminded_at IS NULL`). Una devolución doble responde 409 `loan_already_returned`; la pasada de avisos no avisa de lo que se devolvió entretanto ni avisa dos veces si corren dos pasadas.
   - Actividad: `update` exige que el recuento sea el anterior; si otra alta se adelantó, se vuelve a leer (hasta tres intentos) y, si no, se abre una entrada nueva.
2. **Solo lo que cambió.** El agregado `User` anota qué cambió desde que se cargó (`pullChanges()`, como `pullEvents()` o `pullChangedRows()` de la importación) y el repositorio escribe solo esas columnas. Rol, contraseña y verificación son independientes, así que no necesitan conflicto: se combinan. La verificación conserva la primera fecha (`coalesce`) y `updated_at` toma la mayor (`greatest`).
3. **Monótona.** Los datos que solo avanzan se guardan con `greatest`: las marcas de lectura de una conversación y la fecha del último mensaje (el remitente y la vista previa solo cambian si el mensaje es el más reciente).

Las reglas de unicidad las decide siempre la base de datos: la comprobación previa en el caso de uso es solo un atajo para dar un error claro, y la violación del índice se traduce a un resultado (`insert` de préstamos devuelve `false` → 409 `item_already_lent`).

**Intercambios.** Completar sigue el orden del ADR 044, pero ahora todo lo hecho se deshace si algo falla después: se borran las copias **y los originales ya entregados vuelven a estar en propiedad** (caso de uso `RestoreTradedItem` en `collections`, puerto `Inventory.restore`). Esto sustituye el «límite conocido» del punto 7 del ADR 044.

## Alternativas

- Transacciones `SERIALIZABLE` o `SELECT … FOR UPDATE` en los casos de uso: el dominio y los casos de uso no conocen la base de datos (ADR 001), y los intercambios cruzan módulos con repositorios distintos. Las escrituras condicionadas dan la misma garantía para estos casos sin sacar la transacción de la infraestructura.
- Añadir `version` a `users` y responder 409: obligaría a reintentar en casos de uso que ya han consumido un token de un solo uso (restablecer contraseña). Escribir solo lo cambiado no necesita reintentos.
- Un bloqueo distribuido (Redis) por recurso: más piezas y otro punto de fallo para algo que PostgreSQL resuelve con una condición en el `UPDATE`.

## Consecuencias

- Positivas: ningún caso conocido pierde datos por escrituras simultáneas; los conflictos reales se ven como 409 y no como 500; los contratos de repositorio incluyen pruebas de escrituras cruzadas que corren contra el fake y contra PostgreSQL.
- Negativas o riesgos: quedan límites blandos que se comprueban antes de insertar y que dos peticiones simultáneas pueden superar en una unidad (máximo de sets, de fotos por ítem, de anuncios abiertos y de propuestas diarias). No protegen datos de otras personas y se aceptan. Si dos personas abren a la vez su primera conversación entre ellas, una de las dos peticiones falla con 500 por el índice único de la pareja (se reintenta y funciona). Editar un set (`PUT`) sustituye la lista entera: dos ediciones simultáneas de la misma persona se resuelven por la última.
