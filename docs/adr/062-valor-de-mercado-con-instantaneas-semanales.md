# 062. Valor de mercado estimado con instantáneas semanales

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El documento de diseño (#64) pide un valor de mercado estimado a partir de fuentes propias (lo que paga la comunidad y los anuncios Vendo cerrados del tablón) y, solo con licencia, de un proveedor externo, con instantáneas semanales y una gráfica del valor de cada colección frente a lo pagado. PriceCharting exige licencia comercial para mostrar sus precios a otros usuarios: no se usa sin acuerdo. El valor se enseña siempre como estimación, con su fuente y su número de datos.

## Decisión

1. **Módulo `valuation`** con el puerto `MarketPriceProvider` (una fuente de precios por unidad desde una fecha). Hay dos adaptadores: `CommunityPriceProvider` (lo pagado en ítems ligados a una ficha, que da `collections` con `ListPurchaseSamples`, sin la lista de deseos) y `BoardPriceProvider` (lo que pedían los anuncios Vendo cerrados con ficha, que da `board` con `ListClosedSalePrices`). Un proveedor externo con licencia sería otro adaptador.
2. **Lo pagado se usa solo agregado** (decisión de producto): por ficha y moneda, lo pagado cuenta solo si viene de **al menos 5 personas distintas**, y nunca se enseña el precio de nadie, solo la mediana. Así no se puede deducir lo que pagó una persona concreta.
3. **Estimación**: la **mediana** (resiste precios disparatados) de los datos de los dos últimos años, con un mínimo de 3. Una por ficha y moneda con las dos fuentes, y otra por ficha, plataforma y moneda solo con lo pagado, porque los anuncios no dicen la plataforma. Un ítem usa la de su plataforma si existe y, si no, la de la ficha. No se convierten monedas (#68): cada colección se valora en la suya.
4. **Instantáneas semanales** en `market_price_snapshots` (ficha, plataforma o null, moneda, valor, número de datos por fuente y lunes de la semana en UTC). Una pasada periódica (`MARKET_SNAPSHOTS_ENABLED`, `MARKET_SNAPSHOTS_INTERVAL_HOURS`, cada 24 h por defecto, y la primera un minuto después de arrancar) rehace la instantánea de la semana en curso: la semana queda con el último cálculo.
5. **Evolución de la colección al leer**: el valor de cada semana es la suma, por unidades, de la estimación de los ítems que ya se tenían esa semana (en propiedad o prestados, por fecha de compra o de alta). Se compara con lo pagado **por esos mismos ítems** en la moneda de la colección. No hace falta otra tabla ni otra pasada por colección.
6. **Endpoints solo para la dueña**: `GET /collections/{collectionId}/items/{itemId}/market-value` (estimación, fuente, número de datos, si es de la plataforma o de la ficha y el histórico de 52 semanas) y `GET /collections/{collectionId}/value-history`.
7. **Frontend**: en el ítem, el valor estimado con su fuente y número de datos frente a lo pagado; en la colección, una gráfica del valor frente a lo pagado. Siempre rotulado como estimación.
8. Migración 0038: tabla `market_price_snapshots`, con claves foráneas a `catalog_entries` y `platforms`.

## Alternativas

- Media en lugar de mediana: un solo precio absurdo la arrastra.
- Usar lo pagado sin mínimo de personas, o pedir permiso a cada una: lo primero puede revelar lo que pagó alguien; lo segundo deja casi sin datos (se decidió el agregado anónimo con mínimo de 5).
- Guardar también una instantánea por colección: duplica datos que se calculan al leer a partir de las de las fichas.
- Desglosar por región y estado de conservación: con los datos de hoy casi ninguna combinación llegaría al mínimo. Se deja para cuando haya volumen.

## Consecuencias

- Positivas: estimaciones sin depender de terceros ni de licencias; añadir una fuente es un adaptador.
- Negativas o riesgos: al principio pocas fichas tendrán estimación. Los Vendo cerrados son precios pedidos, no de venta, y un anuncio cerrado puede haberse retirado sin vender. La evolución de una colección cambia si se añaden ítems con fecha de compra antigua, porque se recalcula con lo que hay ahora.
