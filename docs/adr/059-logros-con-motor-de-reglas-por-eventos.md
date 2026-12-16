# 059. Logros e insignias con un motor de reglas que escucha eventos

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El documento de diseño (#61) pide logros que se conceden solos a partir de lo que pasa en la app (catalogar 100 ítems, completar un set, el primer intercambio, valorar mucho), visibles en el perfil público y que cada persona puede ocultar. Cada logro debe poder añadirse sin tocar el resto.

## Decisión

1. **Módulo `achievements` propio**, con la tabla `achievements` (`user_id`, `code`, `earned_at`, `hidden`) y clave primaria `(user_id, code)`: un logro se concede una sola vez. El código no lleva `CHECK` en la base de datos porque la lista crece con cada regla; la valida la aplicación y una fila con un código retirado no se enseña.
2. **Reglas como Strategy** (`domain/achievement-rules.ts`): cada regla declara su código, los eventos que la despiertan, la cifra que mira y cuándo se cumple (`ThresholdRule`: llegar a un mínimo). Añadir un logro es añadir una regla, su código en `@gestocolecciones/contracts` y su texto en los idiomas.
3. **Motor** (`EvaluateAchievements`): se suscribe al bus en proceso a los eventos que nombran las reglas (`ItemAdded`, `TradeCompleted` y `RatingGiven`, que `social` publica ahora al votar). Para cada persona afectada mira solo las reglas que despierta el evento y que aún no tiene, pide cada cifra una sola vez y concede lo que se cumple.
4. **Las cifras vienen de los otros módulos** por casos de uso que exportan: `CountCataloguedItems` (collections, sin la lista de deseos), `HasCompletedSet` (sets), `CountCompletedTrades` (trading) y `CountRatingsGiven` (social, colecciones o ítems distintos valorados). `achievements` no lee tablas ajenas.
5. **Puesta al día al consultar**: `GET /me/achievements` evalúa todas las reglas antes de listar. Así reciben sus logros quienes ya los cumplían antes de existir el módulo y los sets que se completan al crearlos o editarlos, sin un proceso aparte.
6. **Aviso**: cada logro nuevo publica `AchievementUnlocked` y `notifications` crea un aviso `achievement_unlocked` (sin correo, como préstamos y deseos). Sin perfil público no hay a quién nombrar: el logro se concede pero no se avisa.
7. **Endpoints**: `GET /me/achievements` (todos, conseguidos con fecha o pendientes), `PUT /me/achievements/{code}` con `{ hidden }` (404 si no se tiene o no existe) y `GET /profiles/{handle}/achievements`, público, solo con los conseguidos y no ocultos.
8. Migración 0036: tabla `achievements` y nuevo tipo de aviso en el `CHECK` de `notifications`.

## Alternativas

- Calcular los logros al leer, sin guardarlos: no da fecha de consecución ni permite avisar, y cada perfil público dispararía varias consultas a otros módulos.
- Reglas en base de datos configurables por administración: más flexible, pero sin un caso de uso que lo pida y con reglas que necesitan código igualmente.
- Un proceso periódico de puesta al día: añade otra tarea en segundo plano; la puesta al día al consultar cubre lo mismo para quien mira sus logros.

## Consecuencias

- Positivas: un logro nuevo es una clase y un texto; las cifras se piden solo cuando un evento puede cambiar algo.
- Negativas o riesgos: el bus en proceso no reintenta; si un oyente falla, el logro llega en la siguiente acción que lo despierte o al abrir «Mis logros». Un ítem catalogado cuesta ahora unas consultas más (conteo de ítems y sets) hasta conseguir esos logros.
