#!/usr/bin/env bash
set -euo pipefail
export IDF_COMPONENT_MANAGER=0
cmake -S example -B .local/build -DESPVEX_CIRCUIT=ON -DESPVEX_PARALLEL=OFF
ninja -C .local/build -j2
/node --no-liftoff --no-wasm-lazy-compilation tests/circuit.mjs .local/build "$1"
if [[ "$1" != esp32s3 ]]; then
  board=c3-mini
  if [[ "$1" == esp32c6 ]]; then board=c6-display; fi
  ESPVEX_BUILD=.local/build /node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs test --board "$board" --firmware
fi
/node --no-liftoff --no-wasm-lazy-compilation tools/compare-bus.mjs .local/build .local/comparison/esp-emu-1.5.0-wasm/www/pkg .local/runtime/pkg
if [[ "$1" == esp32s3 ]]; then
  /node --no-liftoff --no-wasm-lazy-compilation tests/dual.mjs .local/build
fi
if [[ "$1" == esp32c6 ]]; then
  cmake -S example -B .local/build -DESPVEX_CIRCUIT=OFF -DESPVEX_PARALLEL=ON
  ninja -C .local/build -j2
  ESPVEX_C6_TX=1 /node --no-liftoff --no-wasm-lazy-compilation tests/tx-guest.mjs .local/build
fi
