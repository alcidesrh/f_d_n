#!/usr/bin/env bash
# Trae a este FDN (la laptop) una copia de la base de la VPS y lo deja como una
# instancia que solo trae del legado, con su propia cola (ADR-084). Lo llama
# `make copia-vps si=1`.
#
#   1. Da de alta esta instancia en el legado: su cola empieza ahora, con lo que
#      la VPS aún no procesó. Por eso va antes de la copia: nada queda en medio.
#   2. Copia la base de la VPS (pg_dump por SSH) y la restaura en la de aquí,
#      que se reemplaza entera.
#   3. La neutraliza (app:copia:neutralizar): sin credenciales de Forcon,
#      Cybersource ni correo, sin tokens ni suscripciones push, la
#      sincronización apagada.
#   4. Aplica las migraciones que este código tenga de más.
#
# Antes, en backend/.env.local:
#   SINCRONIZACION_SOLO_TRAER=1
#   SINCRONIZACION_INSTANCIA=laptop      (minúsculas, dígitos, - y _)
#
# Se niega en la VPS (hay .env.prod.local), con el stack apuntando a la base de
# la VPS (scripts/db-remota.sh on) y si la base de aquí es la misma de la VPS.

set -euo pipefail

REMOTE="${VPS_SSH:-root@194.113.67.177}"
REMOTE_CONTAINER="database"
WORKERS=(programador worker worker-pesadas)

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
DC=(docker compose)
DUMP="$ROOT/scratchpad/copia-vps-$(date +%Y%m%d-%H%M%S).dump"
ssh_opts=(-o BatchMode=yes -o ConnectTimeout=10)

die() { echo "copia-vps: $*" >&2; exit 1; }
paso() { printf '\n== %s\n' "$*"; }
# La identidad del clúster de PostgreSQL: distinta en una copia restaurada.
ID_SQL='SELECT system_identifier FROM pg_control_system()'

[ -f .env.prod.local ] && die "esto es la VPS (hay .env.prod.local): la copia es para otro FDN."
[ -f compose.db-remota.yaml ] && die "el stack apunta a la base de la VPS (scripts/db-remota.sh on): scripts/db-remota.sh off primero."
"${DC[@]}" exec -T backend true 2>/dev/null || die "el backend no corre: make up primero."

paso "Identidad de las dos bases"
vps_id=$(ssh "${ssh_opts[@]}" "$REMOTE" "docker exec $REMOTE_CONTAINER sh -c 'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"$ID_SQL\"'") \
    || die "no se pudo leer la base de la VPS por SSH ($REMOTE)."
local_id=$("${DC[@]}" exec -T database sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"$ID_SQL\"")
[ -n "$vps_id" ] && [ -n "$local_id" ] || die "no se pudo leer la identidad de las bases."
[ "$vps_id" = "$local_id" ] && die "la base de aquí es la de la VPS: no se reemplaza."
echo "VPS $vps_id; aquí $local_id"

paso "Deteniendo el segundo plano de aquí"
"${DC[@]}" stop "${WORKERS[@]}"

paso "Alta de esta instancia en el legado"
"${DC[@]}" exec -T backend bin/console app:sincronizacion:instancia alta --no-interaction \
    || die "no se dio de alta (¿SINCRONIZACION_SOLO_TRAER=1 y SINCRONIZACION_INSTANCIA en backend/.env.local?). Nada cambió aquí."

paso "Copiando la base de la VPS"
mkdir -p "$(dirname "$DUMP")"
umask 077
ssh "${ssh_opts[@]}" "$REMOTE" "docker exec $REMOTE_CONTAINER sh -c 'pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Fc'" > "$DUMP" \
    || { rm -f "$DUMP"; die "falló la copia; la base de aquí no se tocó."; }
echo "$(du -h "$DUMP" | cut -f1) en $DUMP"

paso "Reemplazando la base de aquí"
"${DC[@]}" exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -qc "SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
"${DC[@]}" exec -T database sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl --exit-on-error --single-transaction' < "$DUMP" \
    || die "falló la restauración: la base de aquí quedó vacía. Repita make copia-vps si=1 (la copia está en $DUMP)."

paso "Neutralizando la copia"
"${DC[@]}" exec -T backend bin/console app:copia:neutralizar --si --no-es="$vps_id" --no-interaction

paso "Migraciones de este código"
"${DC[@]}" exec -T backend bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration

paso "Arrancando el segundo plano"
"${DC[@]}" up -d "${WORKERS[@]}"
rm -f "$DUMP"

cat <<EOF

Listo: esta base es una copia de la VPS y la instancia lee su propia cola del legado.
  - Cuenta de pruebas: make e2e-usuario
  - Encender la sincronización: pantalla Sincronización, o
      docker compose exec backend bin/console app:sincronizacion:interruptor encender
EOF
