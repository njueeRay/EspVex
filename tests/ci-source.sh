#!/usr/bin/env bash
set -euo pipefail
IDF_TARGET="$1" /node tools/cli.mjs doctor debug --json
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
loop=loop
if [[ "$1" == esp32c6 ]]; then loop=loop-c6; fi
ESPVEX_BUILD=.local/loop /node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs run "$loop"
if [[ "$1" == esp32s3 ]]; then
  # Compile the sources shipped in the Windows ZIP inside the pinned IDF environment.
  tilt=examples/tilt
  if [[ -d .local/windows ]]; then tilt=.local/windows/EspVex/examples/tilt; fi
  cmake -G Ninja -S "$tilt" -B .local/tilt -DIDF_TARGET=esp32s3 \
    -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/tilt/sdkconfig" -DPROJECT_VER=1
  ninja -C .local/tilt -j2
  ESPVEX_BUILD=.local/tilt /node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs test --board szp-s3 --firmware
  if [[ -d .local/windows ]]; then echo 'WINDOWS ZIP SOURCE BUILD PASS'; fi
  /node --no-liftoff --no-wasm-lazy-compilation tests/tilt-http.mjs .local/tilt
  /node tests/bsp.mjs derive .local/derived.json
  export XDG_DATA_HOME="$PWD/.local/user"
  ln -s /opt/espvex/EspVex ".local/Read Only"
  cli="$PWD/.local/Read Only/espvex"
  data="$XDG_DATA_HOME/espvex/.local"
  mkdir -p "$data/deps"
  ln -s "$PWD/.local/deps/lvgl-9.5.0" "$data/deps/lvgl-9.5.0"
  ESPVEX_IDLE_SECONDS=2 "$cli" run voice
  voice=$(find "$data" -name voice.elf -print -quit)
  test -n "$voice"
  ln -sr "$(dirname "$voice")" .local/session-voice
  export ESPVEX_LVGL_DIR="$PWD/.local/deps/lvgl-9.5.0"
  ln -s "$PWD/.local/session-voice/espvex-bsp" .local/voice-bsp
  "$cli" scenario record double-power .local/session-voice ".local/record power.json"
  "$cli" scenario replay ".local/record power.json" .local/session-voice
  echo 'OFFLINE VOICE PACKAGE PASS'
  /node tools/cli.mjs board generate .local/derived.json .local/alt-bsp
  for app in key motion widget dashboard; do
    source_dir="tests/boards/$app"
    cmake -G Ninja -S "$source_dir" -B ".local/session-$app" -DIDF_TARGET=esp32s3 \
      -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/session-$app/sdkconfig" -DPROJECT_VER=1
    ninja -C ".local/session-$app" -j2
  done
  /node --no-liftoff --no-wasm-lazy-compilation tests/session-safety.mjs .local/session-voice .local/session-key
  /node --no-liftoff --no-wasm-lazy-compilation tests/voice.mjs .local/session-voice packs/szp-s3/board.json .local/derived.json
  /node --no-liftoff --no-wasm-lazy-compilation tests/scenario.mjs .local/session-voice packs/szp-s3/board.json
  cp .local/alt-bsp/espvex_board.h .local/voice-bsp/
  ninja -C .local/session-voice -j2
  /node --no-liftoff --no-wasm-lazy-compilation tests/voice.mjs .local/session-voice .local/derived.json packs/szp-s3/board.json
  /node --no-liftoff --no-wasm-lazy-compilation tests/scenario.mjs .local/session-voice .local/derived.json
  cp packs/szp-s3/espvex_board.h .local/voice-bsp/
  ninja -C .local/session-voice -j2
  # The package creates a private cache (umask 077) inside the container.
  # Hand only the public flash segments to the host browser test.
  for file in flasher_args.json bootloader/bootloader.bin partition_table/partition-table.bin voice.bin; do
    install -D -m 0644 ".local/session-voice/$file" ".local/browser-voice/$file"
  done
  unset ESPVEX_LVGL_DIR
  /node --no-liftoff --no-wasm-lazy-compilation tests/gui.mjs .local/session-widget .local/session-dashboard
  /node --no-liftoff --no-wasm-lazy-compilation tests/session.mjs .local/session-key .local/session-motion
  /node --no-liftoff --no-wasm-lazy-compilation tests/session-http.mjs .local/session-key
  cmake -G Ninja -S examples/storage -B .local/storage -DIDF_TARGET=esp32s3 \
    -DPYTHON="$(command -v python)" -DSDKCONFIG="$PWD/.local/storage/sdkconfig" -DPROJECT_VER=1
  ninja -C .local/storage -j2
  ESPVEX_BUILD=.local/storage /node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs run storage
  export XDG_DATA_HOME="$PWD/.local/user"
  cli=/opt/espvex/EspVex/espvex
  "$cli" doctor firmware --json
  "$cli" test --board szp-s3 --media
  recorder=$(dirname "$(find "$XDG_DATA_HOME/espvex/.local" -name szp_recorder.elf -print -quit)")
  ESPVEX_BUILD="$recorder" "$cli" board report szp-s3
  /node --no-liftoff --no-wasm-lazy-compilation tests/recorder.mjs "$recorder"
  ESPVEX_PACK=szp-s3 /node --no-liftoff --no-wasm-lazy-compilation tests/media-http.mjs "$recorder"
  /node tests/bsp.mjs "$recorder" .local/lab-s3.json
  "$cli" board install .local/lab-s3.json
  if ESPVEX_BUILD="$recorder" "$cli" board report lab-s3 >.local/wrong.json; then exit 1; fi
  grep BSP_MISMATCH .local/wrong.json
  "$cli" test --board lab-s3 --media
  /node tests/bsp.mjs "$recorder" check
  "$cli" board remove lab-s3
  cmake -S "$tilt" -B .local/tilt -DESPVEX_EVENT_SOURCE=ON -DESPVEX_EV3=ON
  ninja -C .local/tilt -j2
  grep -aq 'EV1 SOURCE READY' .local/tilt/tilt_panel.bin
  echo 'INPUT SOURCE BUILD PASS'
  "$cli" test media
  build=$(dirname "$(find "$XDG_DATA_HOME/espvex/.local" -name media_probe.elf -print -quit)")
  /node --no-liftoff --no-wasm-lazy-compilation tests/media-http.mjs "$build"
  active="$XDG_DATA_HOME/espvex/.local/active.json"
  echo preserved > "$active"
  before=$(stat -c %y "$build/media_probe.elf")
  ESPVEX_IDLE_SECONDS=2 "$cli" run media
  grep preserved "$active"
  test "$before" = "$(stat -c %y "$build/media_probe.elf")"
  echo 'READONLY PACKAGE BUILD PASS'
fi
