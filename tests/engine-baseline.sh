#!/usr/bin/env bash
set -euo pipefail
base=.local/comparison
mkdir -p "$base"
pkg=esp-emu-1.5.0-wasm/www/pkg
curl -q -fsSL --retry 2 --max-time 90 -o "$base/old.tgz" \
  https://github.com/espressif/esp-emulator/releases/download/v1.5.0/esp-emu-1.5.0-wasm.tar.gz
echo "d7605172e846f932c46b78438ad28cff0af6dc89cf2d8ab7f0dfd56bc891140e  $base/old.tgz" | sha256sum -c -
tar xzf "$base/old.tgz" -C "$base" "$pkg/esp_emu.js" "$pkg/esp_emu_bg.wasm"
if [[ "${1:-}" != --prepare ]]; then
  node --no-liftoff --no-wasm-lazy-compilation tools/compare-engines.mjs .local/build "$base/$pkg" .local/runtime/pkg
fi
