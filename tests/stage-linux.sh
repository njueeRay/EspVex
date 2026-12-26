#!/usr/bin/env bash
# Run from a clean hosted checkout after verifying the external engine.
set -euo pipefail
archive=$(bash packaging/linux.sh)
mkdir .local/readonly
tar -xzf "$archive" -C .local/readonly
(cd .local/readonly/EspVex && sha256sum --quiet -c FILES.sha256)
export XDG_DATA_HOME="$PWD/.local/user"
export ESPVEX_IDLE_SECONDS=1
export cli="$PWD/.local/readonly/EspVex/espvex"
mkdir -p "$XDG_DATA_HOME/espvex/.local"
cp -R .local/runtime "$XDG_DATA_HOME/espvex/.local/"
"$cli" install
