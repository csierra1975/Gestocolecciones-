# syntax=docker/dockerfile:1
# Imagen de producción de la web: estáticos de Angular servidos por nginx sin root.
# Se construye desde la raíz del monorepo:
#   docker build -f apps/frontend/Dockerfile -t gestocolecciones-web .
# Variables en tiempo de ejecución (sin reconstruir la imagen):
#   API_UPSTREAM  URL interna de la API a la que nginx reenvía /api/ (p. ej. http://api:3000).

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/frontend/package.json apps/frontend/
RUN npm ci --workspace @gestocolecciones/contracts --workspace @gestocolecciones/frontend \
      --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/frontend apps/frontend
RUN npm run build -w @gestocolecciones/contracts \
 && npm run build -w @gestocolecciones/frontend

FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
ENV API_UPSTREAM=http://api:3000 \
    CSP_IMG_SRC_EXTRA=""
# La plantilla se resuelve al arrancar con las variables de entorno (envsubst de la imagen).
COPY apps/frontend/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/frontend/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
