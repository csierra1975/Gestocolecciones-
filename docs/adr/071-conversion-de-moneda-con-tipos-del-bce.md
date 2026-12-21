# 071. Conversión de moneda en las estadísticas con los tipos de referencia del BCE

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

Cada importe guarda su moneda y las estadísticas de una colección suman por moneda sin mezclarlas. El documento de diseño (sección «Moneda e idiomas») deja la conversión a una moneda única para una fase posterior, detrás de un puerto `ExchangeRateProvider`, «por ejemplo con los tipos de referencia diarios del BCE» y guardando el tipo usado (#68). Hace falta una fuente que no exija clave, contrato ni pago, y que se pueda citar junto al resultado.

## Decisión

1. **Fuente: los tipos de referencia diarios del BCE** (`https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml`). Son públicos, gratuitos y sin clave; cubren unas 30 monedas frente al euro y se publican hacia las 16:00 (hora de Fráncfort) los días hábiles. El BCE los publica solo a título informativo, así que la interfaz los presenta como una referencia, nunca como el precio de cambio de una operación.
2. **Módulo `exchange-rates`** con el puerto `ExchangeRateSource` (la fuente externa; hoy, el adaptador `EcbExchangeRateSource`) y el repositorio `ExchangeRateRepository`. Expone dos casos de uso: `RefreshExchangeRates` (descarga, valida y guarda) y `ConvertAmounts` (convierte importes y dice con qué tipos). Otra fuente sería otro adaptador.
3. **Descarga segura**: URL fija en el código (ningún dato del usuario la construye), solo HTTPS, sin redirecciones, 10 s de tiempo máximo y 64 KB de tamaño máximo. El XML se lee con `fast-xml-parser` y se valida con Zod y con el dominio (fecha, monedas ISO 4217, tipos decimales positivos) antes de guardarlo. Nada inválido llega a la base de datos.
4. **Se guarda el histórico** en `exchange_rates` (fuente, día, moneda y unidades por 1 €, `numeric(20,10)`), un conjunto de filas por día. Cada conversión devuelve el día, la fuente y los tipos aplicados, así se puede rehacer y comprobar.
5. **Aritmética sin coma flotante**: los tipos se guardan y se operan como decimales exactos escalados a enteros (`bigint`). Para pasar de una moneda a otra se cruza por el euro y se redondea una sola vez, a la unidad mínima de la moneda de destino (mitad hacia fuera del cero), respetando sus decimales (0 en JPY, 2 en EUR...).
6. **Pasada periódica** (`EXCHANGE_RATES_ENABLED`, `EXCHANGE_RATES_INTERVAL_HOURS`, cada 6 h por defecto, y la primera 30 s después de arrancar), como las otras pasadas en proceso. Un fallo de la fuente se registra y no tumba el servidor: se sigue con los últimos tipos guardados.
7. **Estadísticas**: `GET /collections/{collectionId}/stats` añade `converted`, con los totales de lo pagado y de cada campo propio de importe en la moneda de la colección, el día y la fuente de los tipos y cuánto vale una unidad de cada moneda convertida. Una moneda sin tipo de referencia queda fuera de la suma y se nombra en `missingCurrencies`. `converted` es `null` mientras no haya tipos guardados o si la moneda de la colección no tiene tipo del BCE. Los totales por moneda siguen como estaban. `collections` usa `ConvertAmounts` a través de su puerto `CurrencyConverter`.
8. **Frontend**: en cada cifra que mezcla monedas (o que no está en la de la colección) se enseña el total convertido, y debajo la fecha y la fuente de los tipos, los tipos usados y las monedas que han quedado fuera.
9. Migración 0041: tabla `exchange_rates` con clave primaria (fuente, día, moneda) y un `check` de tipo positivo. Se deshace borrando la tabla; ninguna otra depende de ella.

## Alternativas

- Servicios con clave o de pago (Open Exchange Rates, Fixer, exchangerate.host...): más monedas y tipos en el día, pero exigen alta, clave secreta y, según el volumen, contrato. Para unas estadísticas de referencia no compensa.
- Frankfurter u otros espejos de los tipos del BCE: los mismos datos con JSON más cómodo, pero añaden un intermediario sin garantías. Se va a la fuente.
- Convertir con el tipo del día de cada compra: más fiel a lo que costó entonces, pero exige el histórico desde la fecha más antigua y una conversión por ítem. Se deja para cuando haga falta; el histórico que se guarda desde ahora lo permitirá en parte.
- Guardar los totales convertidos: se quedarían viejos con cada ítem nuevo. Se convierte al leer, con los tipos guardados.

## Consecuencias

- Positivas: una cifra única por colección sin depender de claves ni contratos; cada conversión dice con qué tipos se hizo; añadir otra fuente es un adaptador.
- Negativas o riesgos: el BCE no publica todas las monedas (por ejemplo ARS o CLP), y esas quedan fuera del total. Los tipos son de cierre del día hábil anterior como mucho, no en tiempo real. El servidor necesita salida a `www.ecb.europa.eu`; sin ella las estadísticas siguen funcionando, sin conversión.
