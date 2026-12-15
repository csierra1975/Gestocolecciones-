# 033. Exportación CSV y JSON en segundo plano, guardada 24 horas en la base de datos

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La colección es de quien la crea y tiene que poder llevársela entera cuando quiera (#34): para abrirla en una hoja de cálculo, guardar una copia o pasarla a otra herramienta. Una colección grande tarda en leerse y escribirse, así que no conviene hacerlo dentro de una petición HTTP, y la descarga no puede quedar al alcance de nadie más.

## Decisión

1. **Trabajo en segundo plano con BullMQ**, en la misma cola que la importación (ADR 032): `POST /collections/{id}/exports` crea la exportación (`preparing`) y la encola; el trabajador lee los ítems por páginas con el caso de uso público `ListItems` de collections, escribe el fichero y la deja `ready`. La pantalla consulta el estado hasta que está lista.
2. **Dos formatos como estrategia** (`ExportFileFormat`):
   - **CSV** con las mismas columnas y formatos que la plantilla de importación (`columnsOf` y `RowWriter`, el inverso de `readRow`), en UTF-8 con BOM. Un fichero exportado se vuelve a importar sin errores (viaje de ida y vuelta probado).
   - **JSON** completo y versionado (`format`, `version`): la colección, sus campos propios y cada ítem con todos sus datos.
3. **Inyección de fórmulas**: en el CSV, una celda que empieza por `=`, `+`, `-`, `@`, tabulador o retorno lleva delante un apóstrofo (salvo los números negativos), como recomienda OWASP. La importación quita ese apóstrofo para que el viaje de vuelta sea exacto.
4. **El fichero se guarda en PostgreSQL** (`export_files`, `bytea`) y no en el almacenamiento de objetos: es pequeño (unos cientos de KB incluso con miles de ítems), dura 24 horas y así la exportación no añade otra pieza que configurar al desplegar. Al preparar una nueva se borran las caducadas; si se borra la colección, sus exportaciones se van en cascada.
5. **Descarga con la sesión**, no con un enlace firmado: `GET .../exports/{id}/file` exige el token de la persona y responde 404 si no es suya o ha caducado, con `Cache-Control: private, no-store`. El nombre del fichero lo genera la API (`<colección>-<fecha>.csv`, solo letras, números y guiones).

## Consecuencias

- Exportar no depende de S3 ni de disco compartido entre réplicas: cualquier réplica de la API puede servir la descarga.
- Si algún día los ficheros crecen mucho (fotos incluidas, por ejemplo), basta con otra implementación de `ExportJobRepository` que guarde el contenido en el almacenamiento de objetos.
- El CSV es la vía de ida y vuelta con hojas de cálculo; el JSON es la copia de seguridad fiel. Importar desde JSON queda fuera por ahora.
