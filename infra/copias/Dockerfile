# syntax=docker/dockerfile:1
# Copias de seguridad cifradas y su restauración (ADR 080). Lo construye el compose de deploy/:
#   docker compose --profile copias build copias
# La versión mayor de PostgreSQL tiene que ser la del servidor: pg_dump no copia uno más nuevo.
FROM postgres:17-alpine

# age cifra, tar (GNU) empaqueta las fotos y rclone sube las copias a S3 o compatible.
# El usuario 1000 es el mismo que escribe las fotos en la imagen de la API (`node`).
RUN apk add --no-cache age rclone tar \
 && adduser -D -u 1000 copias \
 && install -d -o copias -g copias -m 700 /copias \
 && install -d -o copias -g copias /fotos

COPY copias.sh /usr/local/bin/copias
RUN chmod 755 /usr/local/bin/copias

USER copias
ENTRYPOINT ["copias"]
CMD ["programar"]
HEALTHCHECK --interval=5m --timeout=10s --start-period=15m --start-interval=10s --retries=3 \
  CMD ["copias", "salud"]
