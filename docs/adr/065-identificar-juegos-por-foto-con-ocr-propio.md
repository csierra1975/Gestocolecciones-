# 065. Identificar juegos por la foto de la portada con OCR propio

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

#155 pide que, al dar de alta un juego, se pueda sacar una foto a la portada o a la caja y que la app proponga qué juego es, para precargar el alta con la ficha del proveedor de metadatos. El escáner de códigos de barras ([ADR 054](054-pwa-y-escaner-de-codigos-con-indice-propio.md)) solo sirve para cajas con código y que alguien haya identificado antes; muchas cajas antiguas no tienen código o el índice propio aún no lo conoce.

Hay dos formas de reconocer la foto: un servicio de visión externo (Google Vision, AWS Rekognition, un modelo multimodal), que acierta más pero cuesta dinero, exige claves y saca la foto a un tercero; o leer el texto de la portada (OCR) en nuestro servidor y buscar ese texto en el buscador de metadatos que ya existe. La persona responsable del proyecto decidió el 2026-12-16 empezar por el OCR propio.

## Decisión

1. **OCR con Tesseract en la API.** Se usa `tesseract.js` (Tesseract compilado a WebAssembly) con los modelos de inglés y español de `@tesseract.js-data/eng` y `@tesseract.js-data/spa` (versión `best_int`, unos 3 MB cada uno), instalados como dependencias npm: no se descarga nada en tiempo de ejecución, no hacen falta paquetes del sistema y la imagen Docker sigue siendo la misma ([ADR 027](027-despliegue-portable.md)). Un único worker se crea la primera vez que hace falta y atiende las peticiones en cola.
2. **Detrás de un puerto.** El caso de uso `IdentifyGameFromCover` (módulo `metadata`) depende del puerto `TextRecognizer` (`recognize(imagen) → líneas con texto, confianza, alto y posición`). Cambiar a un servicio de visión externo más adelante es una nueva implementación de ese puerto (o un puerto hermano que devuelva títulos directamente), sin tocar la interfaz ni el frontend. Fake y adaptador real pasan la misma batería de contrato.
3. **De texto a juego.** El dominio (`extractCoverClues`) descarta lo leído con poca confianza o sin letras, quita las marcas de la caja (PlayStation, PEGI, Nintendo...) y reconoce la plataforma por su nombre en la caja. El título suele ser el texto más grande: el primer candidato une las líneas grandes en orden de lectura (títulos a dos líneas) y los siguientes son las líneas mayores por separado. Se prueban hasta tres candidatos en el buscador de metadatos (con la plataforma, si se reconoció) y se devuelve el primero que da resultados; si ninguno da, la respuesta trae los textos leídos para que la persona busque a mano.
4. **La foto se reduce en el dispositivo y no se guarda.** El navegador la reduce a 1600 px de lado mayor y la manda como JPEG (máximo 2 MB). La API comprueba la firma del fichero, la vuelve a reducir con Sharp (orientación EXIF, grises, contraste) y la pasa al OCR; la imagen solo vive en memoria durante la petición. Si la persona quiere guardarla como foto del ítem, el frontend la sube después de crear el ítem por el endpoint de fotos de siempre ([ADR 031](031-fotos-almacenamiento-privado.md)), que la reprocesa sin EXIF.
5. **Límites.** El OCR gasta CPU de nuestro servidor: cada persona puede identificar `COVER_SCANS_PER_DAY` fotos al día (20 por defecto; 429 con el código `cover.daily_limit`) y, para cortar ráfagas, 6 por minuto. Cada lectura tiene un tiempo máximo (`COVER_OCR_TIMEOUT_MS`, 15 s); si se pasa o Tesseract falla, la API responde 503 `cover.ocr_unavailable` y el worker se recrea. Lo que no es JPEG, PNG o WebP, o pasa de 2 MB, se rechaza con 400 sin gastar cupo.
6. **Endpoint.** `POST /metadata/cover-identifications` con la imagen tal cual en el cuerpo (como la subida de fotos), con sesión. Responde los títulos leídos, el texto con el que salieron los candidatos, la plataforma reconocida, el proveedor (para la atribución, [ADR 028](028-terminos-igdb-rawg.md)) y los candidatos.
7. **Captura.** En el alta asistida, junto al escáner de códigos: «Foto de la portada» abre la cámara trasera (`<input type="file" accept="image/*" capture="environment">`) y «Elegir de la galería» abre la galería. Funciona en todos los navegadores, también en Safari y Firefox, que no tienen `BarcodeDetector`.

## Alternativas

- Servicio de visión externo (Google Vision, Rekognition, modelo multimodal): mejor acierto con portadas sin texto claro, pero coste por foto, claves, condiciones de uso y la foto sale a un tercero. Queda como mejora detrás del mismo puerto.
- OCR en el navegador (tesseract.js en el cliente): la foto ni siquiera saldría del dispositivo, pero el móvil tendría que descargar unos 10 MB entre WebAssembly y modelos, y en móviles modestos tarda mucho. Se descarta para no castigar a quien da de alta desde el móvil.
- Tesseract nativo (`apt install tesseract-ocr`) llamado como proceso: algo más rápido, pero añade paquetes del sistema a la imagen y un proceso externo que gestionar; con WebAssembly basta para fotos de 1600 px (menos de un segundo por foto en las pruebas).

## Consecuencias

- Positivas: sin coste ni terceros; la foto no sale de nuestro servidor; funciona en cualquier navegador con cámara o galería; reutiliza el buscador de metadatos, su caché y sus límites.
- Negativas o riesgos: el OCR falla con portadas sin texto legible (logotipos muy estilizados, fotos borrosas o con reflejos); entonces la persona busca a mano con los textos leídos como pista. El worker de Tesseract ocupa del orden de 100 MB de memoria en la API mientras existe. Cada identificación consume hasta tres búsquedas del proveedor de metadatos (con caché).
