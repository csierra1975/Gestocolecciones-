# 082. Silo en lugar de MinIO en el compose de desarrollo

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El compose de desarrollo usaba `minio/minio:latest` como almacenamiento compatible con S3. MinIO dejó de publicar binarios gratuitos, archivó su repositorio en 2026 y en septiembre de 2026 retiró sus imágenes de Docker Hub. Desde entonces, `docker compose up` falla con `pull access denied for minio/minio` y no arranca ningún servicio.

El servicio solo hace falta para probar `MEDIA_STORAGE=s3` en local. Por defecto, las fotos van a disco (ADR 031), y el compose de producción no incluye MinIO.

## Decisión

1. **La imagen pasa a ser [`pgsty/silo`](https://github.com/pgsty/silo)**, un fork de MinIO con licencia AGPL que mantiene el equipo de Pigsty y recibe correcciones de seguridad. Conserva las variables `MINIO_*`, el comando `server /data --console-address`, el formato de los datos, la consola y el cliente `mc` que usa el healthcheck.
2. **Versión fijada**, no `latest`: el arranque es repetible y las subidas de versión pasan por un PR.
3. **El servicio y el volumen se siguen llamando `minio` y `minio-data`**, para no perder datos ni cambiar la configuración de nadie.

## Alternativas

- SeaweedFS o Garage: proyectos independientes y más asentados, pero con otra configuración y sin poder leer los datos de MinIO. Es la salida si Silo deja de mantenerse: la aplicación solo usa la API de S3.
- MinIO AIStor (la edición comercial, con nivel gratuito): depende de las condiciones de la misma empresa que retiró las imágenes.
- Quitar el servicio: se perdería la forma de probar el adaptador de S3 en local.

## Consecuencias

- Positivas: `docker compose up` vuelve a funcionar y los volúmenes existentes sirven.
- Negativas o riesgos: Silo lo mantiene un equipo pequeño, sin garantías de plazos. Por eso queda solo para desarrollo; en producción se recomienda un S3 gestionado o el disco local.
