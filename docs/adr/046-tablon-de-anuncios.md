# 046. Tablón de anuncios de venta, compra y cambio

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Además de los intercambios entre dos personas (ADR 044), la comunidad necesita un lugar donde anunciar lo que se vende, se busca o se quiere cambiar (#48). Un tablón abierto es un blanco claro de estafas y spam, y la plataforma no gestiona pagos ni envíos.

## Decisión

1. **Módulo `board`** con un agregado `Ad`. Tipos: `sell` (vendo), `buy` (compro) y `swap` (cambio). Un anuncio es estructurado: tipo, título (hasta 120 caracteres), descripción opcional (hasta 2000), ficha opcional del catálogo a la que se refiere (clave foránea con `ON DELETE SET NULL`, comprobada al publicar) y precio opcional con moneda ISO.
2. **Precio.** Solo en ventas y compras, en unidades mínimas como entero (como el resto de la API); sin precio significa «a convenir». Un cambio no lleva precio. El precio es informativo: la plataforma no cobra ni intermedia.
3. **Texto plano sin enlaces ni correos.** El título y la descripción se sanean y se rechazan los enlaces (400 `links_not_allowed`) y las direcciones de correo (400 `contact_info_not_allowed`). El trato pasa por los mensajes privados (ADR 042), que ya tienen bloqueos, límites y detección de spam; cada anuncio ofrece «Contactar por mensaje».
4. **Aviso contra estafas.** El tablón y el formulario de publicar muestran siempre un aviso: no pagar por adelantado a desconocidos, desconfiar de precios demasiado buenos y no sacar la conversación de la plataforma, y que la plataforma no gestiona pagos ni envíos.
5. **Ciclo de vida.** Un anuncio nace abierto y caduca a los 60 días. Su dueño puede cerrarlo (vendido, encontrado o retirado; deja de verse en el tablón pero sigue en «Mis anuncios») o borrarlo. No se editan: se cierra y se publica otro. Cerrar usa bloqueo optimista por versión.
6. **Abuso.** Hace falta perfil (409 `profile_required`). Límite de publicaciones al día: 2 si el perfil tiene menos de 7 días y 10 si no (429), y como máximo 20 anuncios abiertos a la vez (409 `too_many_open_ads`).
7. **Lectura pública.** `GET /board/ads` y `GET /board/ads/{id}` no requieren sesión; solo devuelven anuncios abiertos y sin caducar y el alias de quien publica (nunca su id ni su correo). Se filtra por tipo, ficha de catálogo y texto del título (el texto se toma literalmente: se escapan los comodines de `LIKE`). Paginación por cursor opaco, del más reciente al más antiguo. Un anuncio ajeno cerrado o caducado es 404.
8. **Lo que no hay todavía.** Denunciar un anuncio desde el tablón y ocultar los de personas bloqueadas quedan para una ampliación posterior (como en los mensajes, ADR 043); el administrador puede borrar a mano.

## Consecuencias

- Las estafas más corrientes (enlaces a tiendas falsas, sacar el trato fuera) se frenan en el servidor; el resto depende del aviso y de las normas de la comunidad.
- Borrar la cuenta borra sus anuncios (ON DELETE CASCADE sobre `users`).
