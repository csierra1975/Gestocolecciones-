# 053. Informe de colección en PDF

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Para un seguro o para vender una colección hace falta un documento con lo que hay, en qué estado y cuánto costó. #59 pide generar un PDF y poder descargarlo desde la interfaz.

## Decisión

1. **Módulo `appraisal`** con un solo endpoint: `GET /collections/{collectionId}/appraisal?lang=es|en`, que devuelve el PDF como adjunto (`application/pdf`, `Cache-Control: private, no-store`, nombre generado por la API `informe-AAAA-MM-DD.pdf`). Solo la dueña de la colección; la de otra persona es 404. No hay enlaces públicos: la interfaz lo pide con la sesión y lo guarda como Blob, como las exportaciones (ADR 033).
2. **Contenido**: nombre de la colección, fecha de generación, recuento de ítems y unidades, lo pagado sumado **por moneda** (precio de compra × unidades) y una tabla con título, estado, unidades, conservación, fecha de compra y precio de cada ítem, ordenada por título. Entran los ítems que siguen en la colección (**en propiedad** y **prestados**); los «lo quiero», vendidos o pedidos no. Con más de 5 000 ítems el informe se corta y lo dice. Cada hoja lleva numeración y un aviso: **recoge lo declarado por la persona y no es una tasación profesional**. No hay valor de mercado: la app no lo conoce.
3. **PDFKit** (MIT, sin dependencias nativas) con las fuentes estándar del propio formato PDF, así no hay ficheros de fuentes que desplegar. Esas fuentes solo cubren Latin-1: los caracteres fuera de él (por ejemplo, títulos en japonés) salen como «?». El informe sale en español o en inglés (`lang`), con las etiquetas en un diccionario del renderizador; la interfaz pide el idioma activo.
4. **Hexagonal**: el caso de uso construye un modelo de informe puro (`AppraisalReport`) y lo pasa a un puerto `ReportRenderer`; el adaptador de PDFKit es lo único que conoce el formato. Los ítems se leen con `GetCollection` y `ListItems` de `collections`, por páginas, sin tocar sus tablas.
5. **Síncrono**: el PDF se genera en memoria en la propia petición. Con el tope de 5 000 ítems es rápido; si hiciera falta más, se movería a un trabajo en segundo plano como las exportaciones.
6. **Interfaz**: botón «Informe PDF» en la cabecera de la colección.

## Consecuencias

- Los títulos con alfabetos no latinos pierden sus caracteres en el PDF; incrustar una fuente Unicode resolvería eso a costa de desplegarla y de PDFs más pesados.
- Los datos que aparecen en el informe son los que la persona escribió: el valor probatorio para una aseguradora depende de ella.
- Añadir fotos, valor de mercado o un resumen por plataforma serían ampliaciones naturales.
