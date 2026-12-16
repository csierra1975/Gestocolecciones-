# 054. PWA y escáner de códigos con índice propio

- Estado: Aceptada (los puntos 1 y 3 los modifica el [ADR 056](056-indice-de-codigos-sin-reescritura.md))
- Fecha: 2026-12-16

## Contexto

#53 pide que la web se pueda instalar en el móvil y que, al dar de alta un juego, se pueda leer el código de barras de la caja con la cámara. La identificación del producto por su código suele hacerse con un servicio externo (por ejemplo UPCitemdb), pero eso exige una clave, revisar sus condiciones de uso y depender de un tercero. La persona responsable del proyecto decidió dejarlo fuera de momento.

## Decisión

1. **Índice propio de códigos.** Se reutiliza el índice que ya tiene `import-export` (puerto `BarcodeIndex`, tabla `barcode_mappings`, que alimentan las confirmaciones de importación). No hay migración. Se añaden dos endpoints autenticados: `GET /barcodes/{barcode}` (200 con la correspondencia, 400 `invalid_barcode`, 404 `barcode_not_found`) y `PUT /barcodes/{barcode}` para confirmar a qué ficha corresponde un código (la última confirmación gana).
2. **Validación del código.** Se aceptan EAN-8, UPC-A, EAN-13 y GTIN-14 con dígito de control GS1 correcto. Un código mal leído se rechaza antes de tocar la base de datos.
3. **Riesgo de envenenamiento.** Cualquier persona con sesión puede confirmar un código, y la última confirmación manda. Se mitiga con: validación estricta de la forma del proveedor, el identificador y el título (una sola línea, longitud acotada), autenticación obligatoria y límite de peticiones. Aun así, un usuario malintencionado podría asociar mal un código; si aparece abuso, el siguiente paso sería exigir varias confirmaciones coincidentes o revisión de moderación.
4. **Lectura con la cámara.** Se usa `getUserMedia` (cámara trasera) y la API `BarcodeDetector` del navegador (EAN y UPC), sin librerías ni claves. La imagen nunca sale del dispositivo: solo se envía el número. `BarcodeDetector` existe en navegadores Chromium; en Safari y Firefox el componente avisa y ofrece escribir el número, que sigue el mismo camino.
5. **Flujo en el alta.** Código conocido: se carga la ficha del proveedor y se precarga el formulario. Código desconocido: se avisa, la persona busca el juego por título y, al elegirlo, el código queda recordado (mejor esfuerzo: si falla, el alta sigue).
6. **PWA.** `manifest.webmanifest` con iconos, y `@angular/service-worker` solo en producción. El `ngsw-config.json` precarga la propia aplicación y **no define `dataGroups`**: la API y las fotos (`/api/**`, `/media/**`) nunca se cachean ni se sirven de la caché del service worker, de modo que los datos y la sesión no se quedan en el dispositivo.
7. **nginx.** `Permissions-Policy` pasa de `camera=()` a `camera=(self)`; sin ello el navegador bloquea la cámara. Los ficheros del service worker (`ngsw-worker.js`, `ngsw.json`, `safety-worker.js`, `worker-basic.min.js`) se sirven con `Cache-Control: no-cache` para que las versiones nuevas lleguen, aunque el resto de estáticos sigan con caché inmutable de un año.
8. **Fuera de alcance:** UPCitemdb u otra API de códigos, modo sin conexión de los datos y notificaciones push.

## Consecuencias

- Al principio el índice solo conoce lo importado o confirmado: la utilidad crece con el uso.
- Añadir UPCitemdb más adelante es una nueva implementación detrás de `BarcodeIndex`, sin tocar la interfaz.
- La cámara requiere HTTPS (o `localhost`); el despliegue con proxy TLS de `docs/despliegue.md` ya lo cumple.
- Quien instale la PWA puede tardar en ver una versión nueva hasta que el service worker se actualice.
