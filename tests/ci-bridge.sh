#!/usr/bin/env bash
set -euo pipefail
export IDF_COMPONENT_MANAGER=0
cmake -S example -B .local/build -DESPVEX_CIRCUIT=ON
ninja -C .local/build -j2
/node --no-liftoff --no-wasm-lazy-compilation tests/circuit.mjs .local/build "$1"
if [[ "$1" == esp32s3 ]]; then
  /node --no-liftoff --no-wasm-lazy-compilation tests/dual.mjs .local/build
fi
