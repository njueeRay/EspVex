#!/usr/bin/env bash
set -euo pipefail
bash tests/ci-build.sh 1 "$1"
export ESPVEX_GDB_PORT=43331
/node --no-liftoff --no-wasm-lazy-compilation tools/gdb.mjs .local/build > .local/server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat .local/server.log' EXIT
for i in {1..60}; do
  grep -q 'Target 127' .local/server.log && break
  kill -0 "$pid"
  sleep 1
done
/node tests/source.mjs .local/build "$1"
wait "$pid"
trap - EXIT
/node --no-liftoff --no-wasm-lazy-compilation tests/native.mjs .local/build
if [[ "$1" == esp32s3 ]]; then
  export IDF_COMPONENT_MANAGER=0
  cmake -S example -B .local/build -DESPVEX_CIRCUIT=ON
  ninja -C .local/build -j2
  /node --no-liftoff --no-wasm-lazy-compilation tests/circuit.mjs .local/build
fi
