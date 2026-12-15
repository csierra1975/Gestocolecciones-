# 045. Reputación a partir de valoraciones de intercambios completados

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Con los intercambios (ADR 044) hace falta que la comunidad pueda fiarse de quien intercambia (#47). La reputación no debe poder fabricarse fácilmente ni exponer datos privados, y la conversación entre las partes ya existe: son los mensajes privados (ADR 042).

## Decisión

1. **La conversación sobre un intercambio es la de mensajes privados.** Los mensajes son una conversación por pareja de personas (ADR 042), así que no se duplica el canal: desde cada intercambio hay un enlace que abre la conversación con la otra persona (`/messages?to=alias`). Heredan sus límites, el bloqueo y la detección de spam.
2. **Valoraciones.** Solo cuando un intercambio está `completed`, cada parte puede valorar **una vez** a la otra: nota entera de 1 a 5 y un comentario opcional de texto plano, sin enlaces y de hasta 500 caracteres. La clave `(intercambio, valorador)` es única; repetir da 409 `review_already_sent`, valorar antes de completarse 409 `trade_not_completed`, y quien no participa recibe 404. Una valoración no se edita ni se borra.
3. **Reputación pública** (`GET /profiles/{alias}/reputation`, sin sesión): intercambios completados, número de valoraciones y media con un decimal (o `null` sin valoraciones). No incluye comentarios ni identificadores. Los comentarios solo los ve quien los escribió, en su intercambio.
4. **Qué evita fabricar la reputación.** Cada valoración exige un intercambio completado, que a su vez exige que las dos partes hayan confirmado con ítems reales y está limitado por día; no se puede valorar a quien no se ha intercambiado ni valorarse a uno mismo.
5. Las valoraciones se borran en cascada con el intercambio y con las cuentas.

## Consecuencias

- Una persona puede dar una valoración injusta; la denuncia de comentarios es una ampliación posterior (como ocurre con los mensajes privados, ADR 043).
- El orden y el filtrado por reputación en búsquedas no se incluyen.
