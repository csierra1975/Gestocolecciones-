#!/usr/bin/env bash
# Prueba de humo del despliegue con Docker: construye las imágenes, levanta el compose de
# producción (más Mailpit), aplica las migraciones y comprueba web, API, base de datos,
# Redis, Whisper y envío de email a través del nginx de la web. Después hace una copia de seguridad,
# borra los datos y los restaura (ADR 083). Lo usa la CI y se puede lanzar en local:
#   deploy/smoke-test.sh
# Genera secretos de usar y tirar; no toca deploy/.env. Con SKIP_BUILD=true usa las imágenes
# ya construidas (gestocolecciones-api y gestocolecciones-web) en vez de construirlas.
set -euo pipefail

cd "$(dirname "$0")/.."
WEB=http://localhost:8080
ENV_FILE=$(mktemp)
KEY_DIR=$(mktemp -d)
COMPOSE=(docker compose -f deploy/docker-compose.prod.yml -f deploy/docker-compose.smoke.yml --env-file "$ENV_FILE")

cleanup() {
  if [[ "${KEEP_RUNNING:-false}" != "true" ]]; then
    "${COMPOSE[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
  fi
  rm -f "$ENV_FILE" "$KEY_DIR/jwt.pem" "$KEY_DIR/jwt.pub" "$KEY_DIR/copias.txt"
  rmdir "$KEY_DIR"
}
trap cleanup EXIT

openssl genpkey -algorithm ed25519 -out "$KEY_DIR/jwt.pem"
openssl pkey -in "$KEY_DIR/jwt.pem" -pubout -out "$KEY_DIR/jwt.pub"
cat >"$ENV_FILE" <<EOF
APP_URL=$WEB
POSTGRES_PASSWORD=$(openssl rand -hex 24)
REDIS_PASSWORD=$(openssl rand -hex 24)
APP_DATABASE_PASSWORD=$(openssl rand -hex 24)
SMTP_URL=smtp://mailpit:1025
MAIL_FROM=Gestocolecciones <no-reply@example.com>
JWT_PRIVATE_KEY=$(base64 -w0 "$KEY_DIR/jwt.pem")
JWT_PUBLIC_KEY=$(base64 -w0 "$KEY_DIR/jwt.pub")
HIBP_ENABLED=false
TRUST_PROXY=1
MEDIA_SIGNING_SECRET=$(openssl rand -hex 32)
MFA_ENCRYPTION_KEY=$(openssl rand -base64 32)
# El modelo más pequeño, con su propia etiqueta para no pisar la imagen de un despliegue real.
WHISPER_MODEL=Systran/faster-whisper-tiny
WHISPER_IMAGE=gestocolecciones-whisper:smoke
EOF

BUILD_FLAG=--build
[[ "${SKIP_BUILD:-false}" == "true" ]] && BUILD_FLAG=--no-build
fail() {
  echo "FALLO: $1" >&2
  "${COMPOSE[@]}" logs --tail 50 >&2
  exit 1
}

# Si un contenedor no arranca, sus logs dicen por qué.
"${COMPOSE[@]}" up --detach "$BUILD_FLAG" --wait --wait-timeout 300 ||
  fail "los contenedores no arrancan"


echo "Readiness de la API a través de la web"
curl --fail --silent "$WEB/api/v1/health/ready" | grep -q '"status":"up"' || fail "readiness"

echo "SPA: índice y ruta profunda"
curl --fail --silent "$WEB/" | grep -q '<app-root>' || fail "index.html"
curl --fail --silent "$WEB/collections" | grep -q '<app-root>' || fail "ruta de la SPA"

echo "Cabeceras de seguridad"
HEADERS=$(curl --silent --head "$WEB/")
grep -qi '^content-security-policy:' <<<"$HEADERS" || fail "CSP"
grep -qi "^content-security-policy:.*img-src 'self' data: blob: https://images.igdb.com https://media.rawg.io https://image.tmdb.org" <<<"$HEADERS" ||
  fail "img-src de la CSP"
grep -qi '^permissions-policy:.*microphone=(self)' <<<"$HEADERS" || fail "micrófono bloqueado"
if grep -qi '^strict-transport-security:' <<<"$HEADERS"; then fail "HSTS por HTTP"; fi
HTTPS_HEADERS=$(curl --silent --head --header 'x-forwarded-proto: https' "$WEB/")
grep -qi '^strict-transport-security: max-age=' <<<"$HTTPS_HEADERS" || fail "HSTS por HTTPS"

echo "Las fotos de hasta 5 MB pasan por nginx"
# Sin sesión, la API contesta 401; un 413 sería el límite de nginx.
UPLOAD_STATUS=$(head -c 4000000 /dev/zero | curl --silent --output /dev/null --write-out '%{http_code}' \
  --request POST --header 'content-type: image/jpeg' --data-binary @- \
  "$WEB/api/v1/collections/00000000-0000-7000-8000-000000000000/items/00000000-0000-7000-8000-000000000000/photos")
[[ "$UPLOAD_STATUS" == "401" ]] || fail "subida de 4 MB: $UPLOAD_STATUS"

echo "Las fotos las sirve la API, no la regla de estáticos de nginx"
# Sin firma, la API contesta con un Problem Details; un 404 en HTML sería el de nginx.
PHOTO_TYPE=$(curl --silent --output /dev/null --write-out '%{content_type}' \
  "$WEB/api/v1/media/00000000000000000000000000000000.webp")
[[ "$PHOTO_TYPE" == application/problem+json* ]] || fail "foto servida como '$PHOTO_TYPE'"

echo "La API entra en PostgreSQL con un rol sin privilegios"
API_DB_ROLE=$("${COMPOSE[@]}" exec -T postgres psql -U gesto -d gestocolecciones -tAc \
  "SELECT rolsuper OR rolcreatedb OR rolcreaterole FROM pg_roles WHERE rolname = 'gesto_app'")
[[ "$API_DB_ROLE" == "f" ]] || fail "rol de la API: '$API_DB_ROLE'"

echo "La API transcribe con el Whisper del compose"
# Desde el contenedor de la API y con su configuración: un segundo de silencio en WAV basta para
# comprobar la red, la URL y que el modelo está cargable.
"${COMPOSE[@]}" exec -T api node -e '
  const wav = Buffer.alloc(44 + 32000);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + 32000, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(32000, 40);
  const form = new FormData();
  form.append("file", new Blob([wav], { type: "audio/wav" }), "voice.wav");
  form.append("model", process.env.SPEECH_MODEL);
  form.append("language", process.env.SPEECH_LANGUAGE);
  form.append("response_format", "json");
  fetch(process.env.SPEECH_API_URL + "/audio/transcriptions", { method: "POST", body: form })
    .then(async (r) => {
      const body = await r.text();
      if (!r.ok || typeof JSON.parse(body).text !== "string") throw new Error(r.status + " " + body);
    })
    .catch((e) => { console.error(e); process.exit(1); });
' || fail "transcripción con Whisper"

echo "Registro y email de verificación (PostgreSQL, Redis y SMTP)"
EMAIL="humo-$(date +%s)@example.com"
STATUS=$(curl --silent --output /dev/null --write-out '%{http_code}' \
  --header 'content-type: application/json' \
  --data "{\"email\":\"$EMAIL\",\"password\":\"caballo correcto pila grapa\",\"locale\":\"es\"}" \
  "$WEB/api/v1/auth/register")
[[ "$STATUS" == "202" ]] || fail "registro devolvió $STATUS"
RECEIVED=false
for _ in $(seq 1 30); do
  if curl --silent "http://localhost:8025/api/v1/search?query=to:$EMAIL" | grep -q '"messages_count":1'; then
    RECEIVED=true
    break
  fi
  sleep 1
done
[[ "$RECEIVED" == true ]] || fail "no llegó el email de verificación"

echo "Copia de seguridad cifrada, prueba y restauración"
[[ "${SKIP_BUILD:-false}" == "true" ]] || "${COMPOSE[@]}" build copias || fail "imagen de copias"
"${COMPOSE[@]}" run --rm --no-deps -T --entrypoint age-keygen copias >"$KEY_DIR/copias.txt" 2>/dev/null ||
  fail "clave de las copias"
echo "BACKUP_AGE_RECIPIENT=$(sed -n 's/^# public key: //p' "$KEY_DIR/copias.txt")" >>"$ENV_FILE"
# Cuenta con el rol de la API: así se comprueba también que recupera sus permisos.
count_user() {
  "${COMPOSE[@]}" exec -T postgres psql -U gesto -d gestocolecciones -qtA \
    -c 'SET ROLE gesto_app' -c "SELECT count(*) FROM users WHERE email = '$EMAIL'"
}
PHOTO=/app/var/media/humo.webp
"${COMPOSE[@]}" exec -T api sh -c "umask 077; echo foto > $PHOTO" || fail "foto de prueba"
BACKUP=$("${COMPOSE[@]}" run --rm -T copias crear) || fail "crear la copia"
"${COMPOSE[@]}" run --rm -T restauracion probar "$BACKUP" <"$KEY_DIR/copias.txt" || fail "probar la copia"

"${COMPOSE[@]}" exec -T api rm "$PHOTO"
"${COMPOSE[@]}" exec -T postgres psql -U gesto -d gestocolecciones -qc 'TRUNCATE users CASCADE'
[[ "$(count_user)" == 0 ]] || fail "los datos no se borraron antes de restaurar"
"${COMPOSE[@]}" stop api web
"${COMPOSE[@]}" run --rm -T restauracion restaurar "$BACKUP" <"$KEY_DIR/copias.txt" || fail "restaurar"
"${COMPOSE[@]}" up --detach --no-build --wait --wait-timeout 120 || fail "arranque tras restaurar"
[[ "$(count_user)" == 1 ]] || fail "la persona registrada no está tras restaurar"
"${COMPOSE[@]}" exec -T api cat "$PHOTO" | grep -qx foto || fail "la foto no está tras restaurar"
curl --fail --silent "$WEB/api/v1/health/ready" | grep -q '"status":"up"' || fail "readiness tras restaurar"

echo "Despliegue correcto"
