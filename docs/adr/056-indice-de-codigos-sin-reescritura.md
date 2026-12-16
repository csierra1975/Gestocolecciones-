# 056. Índice de códigos: la primera identificación se conserva

- Estado: Aceptada
- Fecha: 2026-12-16
- Modifica: [054](054-pwa-y-escaner-de-codigos-con-indice-propio.md), puntos 1 y 3

## Contexto

El ADR 054 dejó que cualquier persona con sesión confirmara a qué ficha corresponde un código de barras, y que la última confirmación mandara. El índice es compartido, así que una sola cuenta podía reescribir los códigos que otras ya habían identificado y hacer que el escáner propusiera el juego equivocado a todo el mundo. El ADR citaba un límite de peticiones, pero el endpoint solo tenía el global por IP. La auditoría de autorización (#143) lo señaló.

## Decisión

1. **La primera identificación se conserva.** `BarcodeIndex.remember` guarda la correspondencia solo si el código aún no tiene una (`INSERT ... ON CONFLICT DO NOTHING`) y devuelve la que queda guardada. Vale para `PUT /barcodes/{barcode}` y para las importaciones.
2. **Confirmar otra ficha es un conflicto.** Si el código ya apunta a otra ficha, `PUT /barcodes/{barcode}` responde 409 `barcode_already_mapped` y no cambia nada. Confirmar la misma ficha responde 200 con lo guardado. El frontend solo confirma códigos que la consulta dio por desconocidos, así que el flujo de alta no cambia.
3. **Límite por persona.** `ConfirmBarcode` cuenta 30 confirmaciones por persona y hora con el puerto `RateLimiter`, además del límite global por IP. Pasado el límite responde 429.

## Consecuencias

- Nadie puede reescribir lo que otra persona identificó. A cambio, una identificación equivocada se queda hasta que se corrija a mano en la base de datos.
- Quien quiera envenenar el índice solo puede hacerlo con códigos que aún nadie ha identificado, y a un ritmo limitado.
- Si aparecen errores o abuso, el siguiente paso sigue siendo el del ADR 054: varias confirmaciones coincidentes o revisión de moderación.
