#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-up}" in
  up) args=(up --detach --wait --wait-timeout 420) ;;
  config) args=(config --quiet) ;;
  ps|stop) args=("$1") ;;
  *) echo 'Usage: scripts/dev.sh [up|config|ps|stop]' >&2; exit 2 ;;
esac
umask 077
state="${XDG_STATE_HOME:-$HOME/.local/state}/feathersuite/$(pwd -P | sha256sum | cut -c1-16)"
mkdir -p "$state"
if [[ ! -e "$state/lab.env" ]]; then
  ( set -C
    printf 'FS_DB_PASS=%s\nFS_CACHE_PASS=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > "$state/lab.env"
  )
fi
unset FS_DB_PASS FS_CACHE_PASS COMPOSE_PROJECT_NAME COMPOSE_FILE
project="feathersuite_lab_$(sha256sum "$state/lab.env" | cut -c1-16)"
docker compose -p "$project" --env-file "$state/lab.env" -f docker/compose.yaml "${args[@]}"
