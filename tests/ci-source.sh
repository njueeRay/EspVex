#!/usr/bin/env bash
set -euo pipefail
bash tests/ci-build.sh 1 "$1"
/node --no-liftoff --no-wasm-lazy-compilation tools/compare-engines.mjs .local/build .local/comparison/esp-emu-1.5.0-wasm/www/pkg .local/runtime/pkg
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
bash tests/ci-bridge.sh "$1"
export IDF_COMPONENT_MANAGER=0
cmake -G Ninja -S examples/loop -B .local/loop -DIDF_TARGET="$1" \
  -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/loop/sdkconfig" -DPROJECT_VER=1
ninja -C .local/loop -j2
/node --no-liftoff --no-wasm-lazy-compilation tests/loop.mjs .local/loop "$1"
if [[ "$1" == esp32s3 ]]; then
  cmake -G Ninja -S examples/tilt -B .local/tilt -DIDF_TARGET=esp32s3 \
    -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/tilt/sdkconfig" -DPROJECT_VER=1
  ninja -C .local/tilt -j2
  /node --no-liftoff --no-wasm-lazy-compilation tests/tilt.mjs .local/tilt
  /node --no-liftoff --no-wasm-lazy-compilation tests/tilt-http.mjs .local/tilt
  cmake -G Ninja -S examples/storage -B .local/storage -DIDF_TARGET=esp32s3 \
    -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/storage/sdkconfig" -DPROJECT_VER=1
  ninja -C .local/storage -j2
  /node --no-liftoff --no-wasm-lazy-compilation tests/slot.mjs .local/storage
  cmake -G Ninja -S examples/media -B .local/media -DIDF_TARGET=esp32s3 \
    -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/media/sdkconfig" -DPROJECT_VER=1
  ninja -C .local/media -j2
  /node --no-liftoff --no-wasm-lazy-compilation tests/media.mjs .local/media
  /node --no-liftoff --no-wasm-lazy-compilation tests/media-http.mjs .local/media
fi
