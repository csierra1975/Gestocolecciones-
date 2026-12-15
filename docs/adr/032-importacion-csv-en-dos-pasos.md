# 032. Importación de CSV en dos pasos: identificar y revisar, después confirmar

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

Quien empieza a usar la aplicación suele tener ya su colección en una hoja de cálculo (#33). Importarla fila a fila sería lento y, si se crean los ítems a ciegas, la mitad quedarían sin su ficha (portada, año, plataformas) o enlazados al juego equivocado. Los proveedores de metadatos tienen cuota y pueden tardar o fallar, y un fichero puede tener miles de filas.

## Decisión

1. **Módulo `import-export`** que solo usa casos de uso públicos de otros módulos: `GetCollection`, `AddItem` y `DeleteItem` de collections, `GetCollectionType` de type-system, `ListPlatforms` de catalog y `SearchGames` de metadata (puertos `ImportTarget` y `GameFinder`). El formato de fichero es una estrategia (`ImportFormat`): hoy CSV con `csv-parse`; Excel u otra aplicación serían otra clase.
2. **Dos pasos con un `ImportJob` persistido** (`import_jobs` e `import_rows`):
   - **Subir**: se lee el fichero (UTF-8 con o sin BOM; coma, punto y coma o tabulador, detectado en la cabecera; máximo 5 MB y 5.000 filas), cada fila se convierte con el esquema de la colección y se guarda con sus problemas por columna. Las filas con errores se guardan pero no se importan.
   - **Identificar** en segundo plano (BullMQ, ADR 029) con una cadena de estrategias: índice propio de códigos de barras y, si no, búsqueda por título y plataforma en IGDB/RAWG (y sin plataforma si no hay nada). La puntuación es el parecido del título (Dice sobre pares de letras normalizados), penalizado si el juego no salió en esa plataforma. Coincidencia segura si el mejor pasa de 0,9 y saca 0,15 al segundo; si no, se ofrecen hasta 5 candidatos.
   - **Revisar**: la persona elige candidato, alta manual u omitir en cada fila; al confirmar dice qué hacer con las que no decidió.
   - **Importar** en segundo plano: cada fila guarda su resultado (ítem creado o problemas). Confirmar dos veces o repetir el trabajo no duplica ítems. Una fila que falla no detiene las demás.
   - **Deshacer** durante 24 horas: se borran los ítems que creó.
3. **Columnas**: base (`title`, `barcode`, `platform`, `kind`, `status`, `quantity`, `condition`, `acquired_at`, `purchase_price`, `purchase_currency`, `purchase_place`, `description`, `tags`), los campos del tipo por su clave y los propios como `cf.<etiqueta>` o `cf.<clave>`. Se aceptan nombres en español (`título`, `plataforma`, `precio`...), la plataforma en texto libre con una tabla de alias («PS2», «Megadrive») y números, fechas y booleanos como los escribe una hoja de cálculo en español. La plantilla descargable usa las mismas columnas que tendrá la exportación (#34).
4. **Índice de códigos de barras compartido** (`barcode_mappings`): al importar una fila con código y ficha elegida se recuerda; la siguiente vez ese código se identifica sin llamar a nadie. Es dato del catálogo, no personal.
5. **Progreso por consulta**: la pantalla pide el estado cada pocos segundos mientras se identifica o importa.

## Alternativas descartadas

- **Importar directamente, sin revisión**: rápido, pero con fichas equivocadas que luego hay que corregir una a una.
- **Identificar en la propia petición de subida**: con cientos de filas superaría cualquier timeout y gastaría la cuota de golpe.
- **Server-Sent Events para el progreso** (lo que proponía el documento de diseño): exige mantener conexiones abiertas a través de los proxies de cada despliegue (ADR 027); consultar cada pocos segundos basta para un proceso de minutos.
- **Mapeo de columnas en pantalla**: se aplaza. Los alias y la plantilla cubren el caso habitual, y las columnas que no se reconocen se muestran como ignoradas.

## Consecuencias

- Ningún proveedor de los que usamos busca por código de barras: hasta que el índice propio se llene, una fila con solo código y sin título no se puede identificar. Un proveedor de códigos (UPCitemdb, Go-UPC...) encaja detrás de su propio puerto cuando se decida su coste y sus términos.
- Consolas y accesorios no se buscan en los proveedores (sus fichas son de juegos): se importan como alta manual.
- Las importaciones y sus filas se borran con la colección (clave foránea en la migración). No se purgan solas; si ocupan mucho, una tarea periódica puede borrar las antiguas.
