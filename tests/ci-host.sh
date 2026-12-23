#!/usr/bin/env bash
set -euo pipefail
# Use the real ELF frozen at rollback. The runner has no IDF tools on PATH.
elf=$(node -p 'require("./.local/active.json").current.elfHash')
docker run --rm --network none -v "$PWD:/project:ro" -w /project "$1" \
  riscv32-esp-elf-objdump -dlt ".local/symbols/$elf.elf" > ".local/$elf.lines"
node --no-liftoff --no-wasm-lazy-compilation tests/native.mjs "" /project
mkdir .local/code
curl -q -fsSL --max-time 120 --retry 2 https://update.code.visualstudio.com/1.105.1/linux-x64/stable \
  | tar -xz -C .local/code --strip-components=1
test "${GITHUB_ACTIONS:-}" = true && test "${RUNNER_ENVIRONMENT:-}" = github-hosted || exit 64
trap 'tail -80 .local/host.log' EXIT
export ESPVEX_DAP_TRACE=1
timeout -k 8 100 xvfb-run -a .local/code/code --no-sandbox --disable-gpu --disable-updates --disable-extensions --disable-workspace-trust \
  --user-data-dir="$PWD/.local/host" --extensions-dir="$PWD/.local/extensions" \
  --extensionDevelopmentPath="$PWD/editors/vscode" --extensionTestsPath="$PWD/tests/host.cjs" \
  "$PWD" > .local/host.log 2>&1
grep -q 'HOST PASS' .local/host.log
