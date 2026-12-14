# syntax=docker/dockerfile:1
# Imagen de producción de la API. Se construye desde la raíz del monorepo:
#   docker build -f apps/backend/Dockerfile -t gestocolecciones-api .
# La misma imagen sirve la API (por defecto) y el paso de migraciones:
#   docker run --rm -e DATABASE_URL=... gestocolecciones-api node dist/migrate.js

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace @gestocolecciones/contracts --workspace @gestocolecciones/backend \
      --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/backend apps/backend
RUN npm run build -w @gestocolecciones/contracts \
 && npm run build -w @gestocolecciones/backend

# Solo dependencias de ejecución (sin herramientas de build ni de test).
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/backend/package.json apps/backend/
RUN npm ci --omit=dev --workspace @gestocolecciones/contracts \
      --workspace @gestocolecciones/backend --ignore-scripts --no-audit --no-fund

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY --from=deps --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /app/packages/contracts/package.json packages/contracts/
COPY --from=build --chown=root:root /app/packages/contracts/dist packages/contracts/dist
COPY --from=build --chown=root:root /app/apps/backend/package.json apps/backend/
COPY --from=build --chown=root:root /app/apps/backend/dist apps/backend/dist
COPY --from=build --chown=root:root /app/apps/backend/drizzle apps/backend/drizzle
# Directorio de las fotos con MEDIA_STORAGE=local: móntalo como volumen (no es efímero).
RUN mkdir -p /app/var/media && chown node:node /app/var/media
ENV MEDIA_LOCAL_DIR=/app/var/media
WORKDIR /app/apps/backend
# Usuario sin privilegios; el código es de root y de solo lectura para él.
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "./dist/telemetry/register.js", "dist/main.js"]
