# 044. Intercambios de ítems por ítems con máquina de estados

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad quiere cambiar ítems entre personas (#46). Un intercambio involucra a dos personas que pueden actuar a la vez, mueve datos de dos colecciones distintas y es un punto claro de abuso (estafas, spam, presión). Hay que fijar qué estados existen, quién puede hacer cada paso, cómo se evita que dos acciones simultáneas se pisen y qué significa "completar" sobre el modelo de ítems (ADR 005: la ficha del catálogo es compartida y el ítem es la copia de cada persona).

## Decisión

1. **Solo ítems por ítems.** Sin dinero, pagos ni compensaciones (decisión del producto en #52). No hay campo de precio en la propuesta ni en el contrato; un cuerpo con campos de más se rechaza (400).
2. **Módulo `trading`** con un agregado `Trade` y el patrón State. Estados: `proposed`, `accepted`, `rejected`, `cancelled`, `completed`. Cada estado es una clase que define solo las transiciones que admite; las demás dan 409 `trade_invalid_transition` sea quien sea. Transiciones:
   - `proposed` → `accepted` (solo quien recibe, indicando su colección de destino), `rejected` (solo quien recibe) o `cancelled` (solo quien propone).
   - `accepted` → `cancelled` (cualquiera de las dos partes) o `completed`.
   - `rejected`, `cancelled` y `completed` son finales.
     Una acción válida pero que no le toca a quien actúa da 403 `trade_not_allowed`. Quien no participa recibe 404, igual que si no existiera.
3. **Completar exige las dos confirmaciones.** Estando `accepted`, cada parte confirma que el intercambio es real (`confirm`); al confirmar la segunda pasa a `completed`. Confirmar dos veces da 409 `trade_already_confirmed`.
4. **Bloqueo optimista.** Cada transición suma uno a `version` y se guarda con `UPDATE … WHERE version = anterior`; si alguien se adelantó, 409 `trade_version_conflict`. Además el cliente puede enviar `expectedVersion` (la que vio) y el servidor lo comprueba antes de actuar. Dos transiciones concurrentes: solo una gana.
5. **Qué se puede ofrecer y pedir.** Lo ofrecido es un ítem propio en propiedad (`owned`). Lo pedido es un ítem en propiedad, no oculto y de una colección pública: lo privado es 404. Quien propone indica la colección propia donde guardará lo que reciba; quien acepta indica la suya. Ambas deben ser del mismo tipo de colección que el ítem que reciben (si no, 400 `collection_not_suitable`).
6. **Completar copia, no mueve.** Siguiendo ADR 005, el ítem no cambia de dueño: cada persona recibe una **copia** del ítem de la otra (título, descripción, estado de conservación, etiquetas, atributos y enlace con la ficha del catálogo) en su colección de destino, con cantidad 1. La copia empieza limpia de lo privado: sin precio de compra, lugar, fecha de adquisición ni campos personalizados, y visible. Los originales pasan al estado `sold` ("vendido") y dejan de poderse ofrecer. La copia publica `ItemAdded` como cualquier alta.
7. **Atomicidad práctica.** Las dos colecciones pueden ser de módulos y transacciones distintas, así que completar sigue este orden: comprobar que los dos ítems siguen en propiedad, copiar en los dos sentidos, entregar los dos originales (con bloqueo optimista del ítem, de modo que un mismo ítem no se entrega a dos intercambios a la vez) y por último guardar el intercambio como `completed`. Si cualquiera de los pasos anteriores falla, se borran las copias ya hechas y el intercambio sigue `accepted`; si falla al guardar (alguien canceló a la vez), también se borran. Límite conocido: si la segunda entrega falla tras haberse hecho la primera, el primer original ya figura como vendido; es una ventana muy estrecha y recuperable a mano. (Resuelto en el ADR 071: los originales ya entregados vuelven a estar en propiedad.)
8. **Abuso.** Hace falta perfil. Un bloqueo en cualquier sentido (módulo `moderation`) impide proponer y aceptar (403 `trade_not_allowed`), sin decir quién bloqueó. Límite diario de propuestas: 3 si el perfil tiene menos de 7 días y 20 si no (429). No puede haber dos propuestas abiertas entre los mismos dos ítems (índice único parcial; 409 `trade_already_open`). El mensaje es texto plano, de hasta 500 caracteres y **sin enlaces** (400 `links_not_allowed`).
9. **Historial.** El intercambio guarda por id —sin clave foránea— los ítems y las colecciones, y los títulos tal como eran: seguirá siendo legible aunque se borren. Las claves a `users` van en la migración y se borran en cascada con la cuenta.
10. **Eventos.** `TradeProposed`, `TradeAccepted`, `TradeRejected`, `TradeCancelled` y `TradeCompleted` se publican por el bus de eventos de dominio. `TradeCompleted` es la base de la reputación (#47).

## Consecuencias

- Los intercambios no generan todavía avisos en la app: la persona los ve en `/trades`. Enlazarlos con las notificaciones (ADR 041) y el correo (#50) es un paso aparte.
- Las colecciones dejan de reflejar al original como "en propiedad" tras un intercambio; `sold` se reutiliza porque el ítem sale de la colección, no se añade un estado nuevo.
- Nadie puede reabrir un intercambio cerrado: hay que proponer otro.
- La conversación sobre un intercambio y la reputación se describen en el ADR 045.
