# 031. Fotos de los ítems en almacenamiento privado con URLs firmadas

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Cada persona puede subir fotos de sus ítems (#31). Son ficheros de usuario: pueden llevar datos personales en sus metadatos (modelo de cámara, ubicación GPS), pueden ser maliciosos (un SVG con script, un fichero que dice ser JPEG y no lo es, una «bomba» de descompresión) y tienen que poder desplegarse igual en un servidor propio, en Docker o en cualquier nube (ADR 027).

## Decisión

1. **Módulo `media`** con un puerto `PhotoStorage` (`put`, `delete`, `signedUrl`) y dos adaptadores elegidos con `MEDIA_STORAGE`:
   - `local`: disco (un volumen montado). La API sirve cada fichero en `GET /media/:key` solo con una firma HMAC-SHA256 de la clave y la caducidad (`MEDIA_SIGNING_SECRET`), comparada en tiempo constante.
   - `s3`: AWS S3 o cualquier servicio compatible (`S3_ENDPOINT`), con bucket privado y URLs prefirmadas de GET.
2. **Nunca se sirve una URL pública permanente**: las URLs caducan a los 5 minutos (`MEDIA_URL_TTL_SECONDS`) y la lista se pide de nuevo para renovarlas. La interfaz las renueva si una imagen deja de cargar.
3. **Validación del fichero**: el cuerpo es el fichero tal cual (sin multipart), con un límite propio de 5 MB en el parser de Fastify (413 si se pasa). El tipo se decide por la firma (magic bytes: JPEG, PNG o WebP), no por la extensión ni por el `Content-Type`.
4. **Reprocesado con Sharp**: se decodifica y se vuelve a codificar en WebP, con la orientación EXIF aplicada y como mucho 2048 px por lado (1600 px desde el [ADR 093](093-fotos-ligeras.md)). Sharp no copia metadatos, así que EXIF, GPS, XMP e ICC desaparecen; de una imagen animada queda el primer fotograma; hay un tope de píxeles al decodificar. Lo que se guarda es siempre la imagen reprocesada.
5. **Nombres aleatorios** de 128 bits (`<hex>.webp`) generados por el servidor; nada del nombre del cliente llega al almacenamiento. El adaptador de disco rechaza cualquier clave con otra forma (no hay rutas `../`).
6. **Propiedad**: las operaciones comprueban que el ítem es de la persona a través del caso de uso `GetItem` del módulo collections (puerto `ItemAccess`); una foto ajena da el mismo 404 que una inexistente. Como mucho 12 fotos por ítem.
7. **Borrado sin acoplar módulos**: `item_photos.item_id` tiene una clave foránea a `items` con `ON DELETE SET NULL`. Al borrar un ítem o su colección, sus fotos quedan huérfanas y una tarea periódica (BullMQ, ADR 029) borra el fichero y después la fila. Así collections no conoce a media. Al borrar una foto concreta se borra primero el fichero y luego la fila, para que un fallo del almacenamiento no deje ficheros sin dueño.

## Alternativas descartadas

- **Subida directa del navegador al bucket con URL prefirmada de PUT**: ahorra tráfico a la API, pero el fichero llegaría sin validar ni reprocesar (con su EXIF) y no funciona igual con el disco local.
- **Bucket público o CDN pública**: cualquiera con el enlace vería las fotos para siempre.
- **multipart/form-data**: añade una dependencia y un parser más; un solo fichero por petición no lo necesita.
- **Borrar los ficheros desde collections al borrar un ítem**: acoplaría collections a media (y una colección con miles de fotos haría lento el borrado).

## Consecuencias

- Con `local` y varias réplicas de la API, el directorio tiene que ser compartido; si no, se usa `s3`.
- El borrado de los ficheros de un ítem borrado no es inmediato (como mucho, el intervalo de la purga).
- La imagen de la API incluye las librerías nativas de Sharp (paquete precompilado para Linux).
