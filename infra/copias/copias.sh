#!/usr/bin/env bash
# Copias de seguridad cifradas de la base de datos y las fotos (ADR 082, guía en
# docs/despliegue.md, «Copias de seguridad»).
#
#   copias programar            una copia al día a partir de BACKUP_HOUR_UTC (por defecto)
#   copias crear                una copia ahora
#   copias listar               copias que hay en el servidor
#   copias probar [copia]       restaura en una base de datos temporal, la comprueba y la borra
#   copias restaurar <copia>    restaura la base de datos y las fotos
#   copias salud                código 0 si la última copia es reciente y está subida
#
# Cada copia es un directorio con la fecha en UTC (20261221T030000Z) y sus ficheros cifrados con
# la clave pública BACKUP_AGE_RECIPIENT. El servidor no guarda la clave privada: `probar` y
# `restaurar` la leen de la entrada estándar.
set -euo pipefail
umask 077

BACKUP_DIR=${BACKUP_DIR:-/copias}
MEDIA_DIR=${MEDIA_DIR:-/fotos}
BACKUP_HOUR_UTC=${BACKUP_HOUR_UTC:-3}
BACKUP_RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
CHECK_INTERVAL_SECONDS=300
PENDING_UPLOAD="$BACKUP_DIR/.subida-pendiente"
STAMP_REGEX='^[0-9]{8}T[0-9]{6}Z$'

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >&2; }
die() {
  log "ERROR: $*"
  exit 1
}

stamp_at() { date -u -d "@$1" +%Y%m%dT%H%M%SZ; }

# Solo las copias terminadas: mientras se hacen, el directorio acaba en .parcial.
list_backups() {
  local path name
  for path in "$BACKUP_DIR"/*/; do
    name=$(basename "$path")
    [[ "$name" =~ $STAMP_REGEX ]] && echo "$name"
  done
  return 0
}

latest_backup() { list_backups | tail -n 1; }

check_settings() {
  [[ "${BACKUP_AGE_RECIPIENT:-}" == age1* ]] ||
    die "define BACKUP_AGE_RECIPIENT con la clave pública (age1...) que da age-keygen"
  [[ "$BACKUP_HOUR_UTC" =~ ^([0-9]|1[0-9]|2[0-3])$ ]] || die "BACKUP_HOUR_UTC va de 0 a 23"
  [[ "$BACKUP_RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]] ||
    die "BACKUP_RETENTION_DAYS tiene que ser un número de días mayor que 0"
}

archive_media() {
  # Con 1, GNU tar avisa de que una foto cambió o se borró mientras leía: la copia vale.
  local status=0
  tar --create --directory "$MEDIA_DIR" . || status=$?
  ((status <= 1))
}

# Una copia a mano y la diaria no pueden coincidir: la segunda borraría lo que lleva la primera.
create_backup() {
  (
    flock -n 9 || {
      log "ya hay otra copia en marcha"
      exit 1
    }
    write_backup
  ) 9>"$BACKUP_DIR/.candado"
}

# Cada paso lleva su `|| return 1`: bash ignora `set -e` en una función llamada desde un `if`.
write_backup() {
  local stamp partial
  stamp=$(stamp_at "$(date +%s)")
  partial="$BACKUP_DIR/$stamp.parcial"
  # Restos de una copia interrumpida.
  rm -rf -- "${BACKUP_DIR:?}"/*.parcial
  mkdir "$partial" || return 1
  # Primero la base de datos: una foto subida entre medias solo sobra en el fichero de fotos.
  # Un fallo en cualquier punto de la tubería deja la copia sin terminar.
  pg_dump --format=custom --no-owner --no-privileges |
    age --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial/base-de-datos.dump.age" || return 1
  if [[ "${MEDIA_STORAGE:-local}" == local ]]; then
    archive_media |
      age --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial/fotos.tar.age" || return 1
  fi
  if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then touch "$PENDING_UPLOAD" || return 1; fi
  mv "$partial" "$BACKUP_DIR/$stamp" || return 1
  log "copia creada: $stamp ($(du -sh "$BACKUP_DIR/$stamp" | cut -f1))"
}

upload_pending() { [[ -n "${BACKUP_S3_BUCKET:-}" && -e "$PENDING_UPLOAD" ]]; }

# Copia al bucket lo que falte. Nunca borra allí: la caducidad se pone en el propio bucket.
upload_backups() {
  export RCLONE_CONFIG=/dev/null RCLONE_CONFIG_FUERA_TYPE=s3 RCLONE_CONFIG_FUERA_PROVIDER=Other
  [[ -n "${BACKUP_S3_ENDPOINT:-}" ]] || RCLONE_CONFIG_FUERA_PROVIDER=AWS
  export RCLONE_CONFIG_FUERA_ENDPOINT="${BACKUP_S3_ENDPOINT:-}"
  export RCLONE_CONFIG_FUERA_REGION="${BACKUP_S3_REGION:-us-east-1}"
  export RCLONE_CONFIG_FUERA_ACCESS_KEY_ID="${BACKUP_S3_ACCESS_KEY_ID:-}"
  export RCLONE_CONFIG_FUERA_SECRET_ACCESS_KEY="${BACKUP_S3_SECRET_ACCESS_KEY:-}"
  export RCLONE_CONFIG_FUERA_ENV_AUTH=true RCLONE_CONFIG_FUERA_NO_CHECK_BUCKET=true
  rclone copy --immutable --exclude '*.parcial/**' --exclude '.*' \
    "$BACKUP_DIR" "fuera:$BACKUP_S3_BUCKET" || return 1
  rm -f "$PENDING_UPLOAD"
  log "copias subidas a $BACKUP_S3_BUCKET"
}

# Solo se llama tras una copia correcta: si fallan todas, las antiguas se conservan.
delete_expired() {
  local limit name
  limit=$(stamp_at $(($(date +%s) - BACKUP_RETENTION_DAYS * 86400)))
  while read -r name; do
    if [[ "$name" < "$limit" ]]; then
      rm -rf -- "${BACKUP_DIR:?}/${name:?}"
      log "copia caducada borrada: $name"
    fi
  done < <(list_backups)
}

upload_and_expire() {
  if upload_pending; then upload_backups || return 1; fi
  delete_expired
}

schedule() {
  local now offset due latest
  offset=$((BACKUP_HOUR_UTC * 3600))
  log "una copia al día a partir de las $BACKUP_HOUR_UTC:00 UTC; se guardan $BACKUP_RETENTION_DAYS días"
  while true; do
    # Se mira qué copia toca en vez de dormir hasta la hora: así un reinicio o un fallo no se
    # saltan el día, y lo que falla se reintenta en la siguiente vuelta.
    now=$(date +%s)
    due=$(stamp_at $(((now - offset) / 86400 * 86400 + offset)))
    latest=$(latest_backup)
    if [[ -z "$latest" || "$latest" < "$due" ]]; then
      if create_backup; then
        upload_and_expire || log "ERROR: no se pudo subir la copia"
      else
        log "ERROR: la copia ha fallado; se reintenta en $CHECK_INTERVAL_SECONDS s"
      fi
    elif upload_pending; then
      upload_and_expire || log "ERROR: no se pudo subir la copia"
    fi
    sleep "$CHECK_INTERVAL_SECONDS" &
    wait $!
  done
}

health() {
  local latest
  latest=$(latest_backup)
  # 26 horas: un día y margen para que termine la copia.
  [[ -n "$latest" && ! "$latest" < "$(stamp_at $(($(date +%s) - 26 * 3600)))" ]] ||
    die "la última copia es de ${latest:-nunca}"
  if upload_pending; then die "hay copias sin subir al bucket"; fi
}

check_backup() {
  [[ "$1" =~ $STAMP_REGEX && -d "$BACKUP_DIR/$1" ]] || die "no existe la copia '$1' (mira: copias listar)"
}

# La clave se queda en una variable: no toca el disco ni aparece en la lista de procesos.
read_identity() {
  [[ ! -t 0 ]] || die "pasa la clave privada por la entrada estándar: ... < clave-copias.txt"
  IDENTITY=$(cat)
  [[ "$IDENTITY" == *AGE-SECRET-KEY-* ]] || die "la entrada estándar no es una clave privada de age"
}

decrypt() { age --decrypt --identity <(printf '%s\n' "$IDENTITY") "$1"; }

sql() { psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 "$@"; }

# Restaura en una base de datos nueva, sin tocar la que está en uso.
restore_database_into() {
  createdb --template=template0 "$2" || return 1
  decrypt "$BACKUP_DIR/$1/base-de-datos.dump.age" |
    pg_restore --no-owner --no-privileges --exit-on-error --single-transaction --dbname "$2" ||
    return 1
  [[ "$(sql --dbname "$2" --command "SELECT count(*) > 0 FROM drizzle.__drizzle_migrations")" == t ]]
}

test_backup() {
  local stamp=$1 scratch
  scratch="copias_prueba_$(date +%s)"
  check_backup "$stamp"
  read_identity
  # shellcheck disable=SC2064  # el nombre se fija ahora a propósito
  trap "dropdb --if-exists '$scratch'" EXIT
  restore_database_into "$stamp" "$scratch" || die "la base de datos de $stamp no se restaura"
  log "base de datos correcta: $(sql --dbname "$scratch" --command 'SELECT count(*) FROM users') personas," \
    "$(sql --dbname "$scratch" --command 'SELECT count(*) FROM items') ítems"
  if [[ -e "$BACKUP_DIR/$stamp/fotos.tar.age" ]]; then
    local names
    names=$(decrypt "$BACKUP_DIR/$stamp/fotos.tar.age" | tar --list) || die "las fotos de $stamp no se leen"
    log "fotos correctas: $(grep -vc '/$' <<<"$names" || true) ficheros"
  fi
  log "la copia $stamp se puede restaurar"
}

restore_backup() {
  local stamp=$1 suffix fresh previous connections
  suffix=$(date +%s)
  fresh="${PGDATABASE}_nueva_$suffix"
  previous="${PGDATABASE}_anterior_$suffix"
  check_backup "$stamp"
  read_identity
  connections=$(sql --dbname postgres --set db="$PGDATABASE" \
    <<<"SELECT count(*) FROM pg_stat_activity WHERE datname = :'db'")
  [[ "$connections" == 0 ]] || die "hay $connections conexiones a $PGDATABASE: para antes la API (stop api web)"

  if ! restore_database_into "$stamp" "$fresh"; then
    dropdb --if-exists "$fresh"
    die "la base de datos no se restaura; no se ha cambiado nada"
  fi
  if [[ -e "$BACKUP_DIR/$stamp/fotos.tar.age" ]]; then
    # Los nombres son aleatorios y no se reutilizan: solo se añaden las fotos que falten.
    if ! decrypt "$BACKUP_DIR/$stamp/fotos.tar.age" |
      tar --extract --directory "$MEDIA_DIR" --skip-old-files --touch; then
      dropdb --if-exists "$fresh"
      die "las fotos no se restauran; la base de datos no se ha cambiado"
    fi
  fi
  # Las dos a la vez: o se cambia la base de datos entera o se queda la que había.
  sql --dbname postgres --single-transaction \
    --set current="$PGDATABASE" --set fresh="$fresh" --set previous="$previous" <<'SQL'
ALTER DATABASE :"current" RENAME TO :"previous";
ALTER DATABASE :"fresh" RENAME TO :"current";
SQL
  log "restaurada la copia $stamp; la base de datos de antes queda como $previous"
  log "ahora repite el 'up -d' del despliegue: las migraciones devuelven sus permisos a la API"
}

case "${1:-programar}" in
  programar)
    check_settings
    trap 'exit 0' TERM INT
    schedule
    ;;
  crear)
    check_settings
    create_backup || die "la copia ha fallado"
    upload_and_expire || die "la copia está en el servidor, pero no se pudo subir"
    latest_backup
    ;;
  listar) list_backups ;;
  probar)
    stamp=${2:-$(latest_backup)}
    test_backup "$stamp"
    ;;
  restaurar) restore_backup "${2:?Indica la copia: copias restaurar <copia>}" ;;
  salud) health ;;
  *) die "orden desconocida: $1" ;;
esac
