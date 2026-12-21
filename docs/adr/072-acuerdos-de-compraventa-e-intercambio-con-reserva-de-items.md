# 072. Acuerdos de compraventa e intercambio, con reserva de ítems

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Las personas cierran tratos fuera de la app (en el tablón, por mensajes) y quieren que quede constancia de lo pactado: qué ítems entrega cada parte, el precio, cómo se entrega y quién paga el envío. Mientras el trato sigue vivo, los ítems no deberían poder venderse, prestarse, intercambiarse ni borrarse por otro lado.

Ya existen dos cosas parecidas, pero no sirven:

- **Intercambios (ADR 044)**: ítem por ítem, sin dinero por decisión de producto (#52), y al completarse copian los ítems a la colección de quien recibe. No admiten precio, envío ni varios ítems.
- **Préstamos (ADR 050)**: el ítem sigue siendo de quien presta y la otra persona ni siquiera usa la app.

## Decisión

1. **Módulo `agreements`**, aparte de `trading`. Un acuerdo es solo una **constancia**: no mueve dinero, no tiene valor legal y la app no garantiza nada; la interfaz lo dice en el formulario y en la lista. Se mantiene la decisión de #52 para los intercambios: el dinero solo aparece aquí, como un término más que las dos partes aceptan.
2. **Tipos.** `sale` (compraventa): los ítems van de un solo lado (quien propone vende o compra) y el precio es obligatorio; paga siempre quien no entrega ítems. `exchange` (intercambio): hay ítems de los dos lados y el dinero, si lo hay, es una compensación con `pricePaidBy` explícito. Hasta 10 ítems por lado, sin repetir.
3. **Términos.** Precio y gastos de envío con `Money` (entero en unidades mínimas + ISO 4217) y quién los paga (`proposer` o `counterparty`); entrega `in_person` o `shipping` (los gastos de envío solo con envío); datos de envío o de la cita (hasta 500) y otros términos (hasta 1000), en texto plano y **sin enlaces**. Los datos de envío pueden incluir una dirección: solo los ven las dos partes. Los términos no cambian tras registrarse: si hay que cambiarlos, se cancela y se registra otro.
4. **Máquina de estados** con el patrón State, como los intercambios: `proposed` → `accepted` (solo la otra parte) | `rejected` (solo la otra parte) | `cancelled` (solo quien propuso); `accepted` → `cancelled` (cualquiera) | `fulfilled` (cuando **confirman las dos**). Finales: `rejected`, `cancelled`, `fulfilled`. Errores: 409 `agreement_invalid_transition`, 403 `agreement_not_allowed`, 409 `agreement_already_confirmed`; quien no participa recibe 404.
5. **Bloqueo optimista** (ADR 044 y 071): cada transición suma uno a `version` y se guarda con `UPDATE … WHERE version = anterior` (409 `agreement_version_conflict`); el cliente envía `expectedVersion`. Solo se escriben las columnas de estado, nunca la fila entera.
6. **Reserva de ítems en `items.locked_by`.** El bloqueo es una propiedad del ítem y lo hace cumplir su dueño, `collections`, que exporta `ReserveItems`, `ReleaseReservedItems` y `HandOverReservedItems`. Cada operación es **una sola escritura condicionada**:
   - reservar: `SET locked_by = acuerdo, version = version + 1 WHERE id AND owner_id AND status = 'owned' AND locked_by IS NULL`; de dos acuerdos que piden el mismo ítem a la vez solo gana uno. Varios ítems: todos o ninguno (si uno falla, se liberan los ya reservados) y 409 `item_unavailable`.
   - liberar y entregar: `WHERE locked_by = acuerdo`, así que son idempotentes y nunca tocan la reserva de otro acuerdo. Entregar deja el ítem en `sold`.
   - La edición normal del ítem **no escribe** `locked_by`, y reservar sube la versión: una edición con una versión anterior a la reserva da conflicto.
7. **Qué impide la reserva**: borrar el ítem (409 `item_locked`), cambiar su estado (409 `item_locked`; el resto de campos se puede retocar), borrar su colección (409 `collection_has_locked_items`), y comprometerlo en otro sitio: `FindTradableItem` deja de encontrarlo, así que no se puede ofrecer ni pedir en un intercambio, prestar ni poner en otro acuerdo, y `ReleaseTradedItem` no lo entrega.
8. **Cuándo se reserva y se libera.** Los ítems de quien propone se reservan **al proponer** (antes de guardar el acuerdo: si falla, no queda nada registrado); los de la otra parte, **al aceptar** (si alguno ya no está libre, el acuerdo sigue propuesto). Al rechazar o cancelar, primero se guarda el estado y después se liberan; al cumplirse, primero se guarda y después se entregan. Si algo falla entre medias, un ítem queda reservado por un acuerdo cerrado, nunca libre con el acuerdo abierto; como liberar y entregar son idempotentes, se puede reparar repitiendo la operación.
9. **Qué se puede poner.** Lo propio, en propiedad y libre. De la otra parte, solo ítems en propiedad, no ocultos y de colecciones públicas (lo privado es 404 `item_not_found`, como en los intercambios). Hace falta perfil; un bloqueo en cualquier sentido impide proponer y aceptar (403); mismo límite diario de propuestas que los intercambios (3 si el perfil tiene menos de 7 días, 20 si no).
10. **Historial.** El acuerdo guarda los ítems por id y título, en `jsonb` y sin clave foránea: sigue legible aunque se borren después. Las claves a `users` van en la migración y se borran en cascada con la cuenta, como los intercambios.
11. **Eventos.** `AgreementProposed`, `AgreementAccepted`, `AgreementRejected`, `AgreementCancelled` y `AgreementFulfilled` se publican por el bus de eventos. De momento nadie los escucha.

## Consecuencias

- El acuerdo cumplido no copia los ítems a la colección de quien los recibe (a diferencia del intercambio): es una constancia y cada persona decide si da de alta lo que recibe. Copiarlos sería una mejora natural.
- La otra parte se entera del acuerdo en `/agreements`; enlazar los eventos con las notificaciones (ADR 041) y el correo es un paso aparte.
- Un préstamo activo no cambia el estado del ítem (ADR 050), así que un ítem prestado se puede poner en un acuerdo; al revés no: lo reservado no se presta.
- Riesgos que se aceptan: borrar una colección comprueba primero que no haya reservas y luego borra, así que una reserva que llegue justo entre medias se pierde con la colección (el acuerdo conserva los títulos); el límite diario es blando, como en los intercambios.
- Intercambios y acuerdos conviven. Si con el uso los acuerdos de tipo intercambio sustituyen a los intercambios, se valorará unificarlos en otro ADR.
- La migración añade la tabla `agreements` y la columna `items.locked_by`; deshacerla es borrar ambas.
