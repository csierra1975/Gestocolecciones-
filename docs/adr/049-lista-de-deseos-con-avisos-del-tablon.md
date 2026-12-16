# 049. Lista de deseos con avisos del tablón

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Quien colecciona busca cosas concretas y el tablón (ADR 046) es donde aparecen. #54 pide una lista de deseos y que avise cuando el tablón tenga algo que encaje.

## Decisión

1. **Módulo `wishlist`**, privado: cada persona solo ve y borra sus deseos (`GET`, `POST` y `DELETE /me/wishlist`; ajeno o inexistente es 404). Un deseo tiene título (hasta 120 caracteres), nota opcional (hasta 300), precio máximo opcional con moneda y, si se quiere recibir avisos, una **ficha del catálogo** (clave foránea con `ON DELETE CASCADE`, comprobada al añadir). Texto plano y sin enlaces, como en el tablón. Máximo 200 deseos por persona (409 `too_many_wishes`).
2. **Cuándo encaja un anuncio.** Solo con deseos ligados a una ficha, y solo si el anuncio es una **venta o un cambio de esa misma ficha** (las compras no). Con precio máximo, el anuncio debe costar eso o menos en la **misma moneda**; un anuncio «a convenir» (sin precio) encaja. Un deseo sin ficha es solo una anotación y nunca avisa.
3. **Cómo se avisa, sin que los módulos se conozcan.** El tablón publica `AdPublished` al crear un anuncio; `wishlist` lo escucha, busca los deseos de esa ficha y publica `WishlistMatched` por cada **persona** que encaja (una sola vez aunque tenga varios deseos de la ficha, y nunca a quien publica el anuncio). `notifications` convierte `WishlistMatched` en un aviso `wishlist_match` a través del outbox (ADR 041): el aviso lleva el título del anuncio y el alias de quien vende, y enlaza al tablón. La migración amplía el `CHECK` de tipos de aviso.
4. **Sin correo, de momento.** Los avisos `wishlist_match` solo salen en la app: las preferencias de correo (ADR 048) no tienen casilla para ellos y `wantsEmailFor('wishlist_match')` es siempre falso. Añadirlos pide una casilla nueva y su plantilla.
5. **Cómo se liga un deseo a una ficha desde la interfaz.** La ficha del catálogo solo existe cuando alguien da de alta un ítem de forma asistida, así que: en la ficha pública de un ítem con ficha hay «Añadir a mis deseos» (lleva a `/wishlist?entry=…&title=…`, con el formulario relleno) y, en mi propio ítem con ficha, «Publicar en el tablón» (lleva a `/board/new?entry=…&title=…`) para que el anuncio lleve la ficha. Sin buscador de catálogo propio, un deseo escrito a mano queda sin avisos y el formulario lo dice.

## Consecuencias

- Los avisos dependen de que el anuncio y el deseo apunten a la misma ficha; el tablón sigue admitiendo anuncios sin ficha, que no avisan a nadie.
- Un anuncio publicado antes de crear el deseo no avisa (el aviso nace al publicar); el deseo no mira el tablón hacia atrás.
- El aviso se genera dentro del proceso al publicar el anuncio: un fallo de `wishlist` se registra y no impide publicar (bus de eventos, ADR 041).
- Un buscador de fichas del catálogo (sin necesidad de pasar por un ítem) sería la mejora natural.
