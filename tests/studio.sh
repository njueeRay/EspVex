#!/usr/bin/env bash
set -euo pipefail
# Test runners may not ship CJK glyphs. Keep preview fonts local to this job.
if ! fc-list :lang=zh | grep . >/dev/null; then
  mkdir -p .local/fonts
  (cd .local/fonts && apt-get download fonts-wqy-zenhei && dpkg-deb -x ./*.deb .)
  export XDG_DATA_HOME="$PWD/.local/fonts/usr/share"
  fc-cache "$XDG_DATA_HOME/fonts"
  fc-list :lang=zh | grep . >/dev/null
fi
npm install --ignore-scripts --no-fund --no-audit --prefix .local/ui playwright-core@1.56.1
node tools/plugin.mjs install plugins/thermometer.json "$(sha256sum plugins/thermometer.json | cut -d' ' -f1)"
ESPVEX_PORT=42901 ESPVEX_IDLE_SECONDS=60 node serve.mjs &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in {1..15}; do
  if curl -sf http://127.0.0.1:42901/studio >/dev/null; then break; fi
  sleep 1
done
timeout 90 node tests/studio.mjs
