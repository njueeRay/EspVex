#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(node -p 'process.platform+"-"+process.arch+"-"+process.versions.node.split(".")[0]')" = linux-x64-22
runtime=$(realpath "$(command -v node)")
license=$(dirname "$runtime")/../LICENSE
test -s "$license"
mkdir -p .local/packages
stage=$(mktemp -d .local/packages/linux.XXXXXXXX)
root=$stage/EspVex
mkdir -p "$root/app"
git archive HEAD -- VERSION example examples packs sdk boards drivers models web tools plugins workbench.mjs serve.mjs tests/fabric.mjs tests/parallel.mjs tests/slot.mjs tests/loop.mjs tests/media.mjs tests/tilt.mjs | tar xf - -C "$root/app"
cp "$runtime" "$root/node"
cp "$license" "$root/NODE-LICENSE.txt"
cp LICENSE packaging/espvex "$root"
cp packaging/portable.md "$root/README.md"
chmod +x "$root/espvex"
node -p 'JSON.stringify({node:process.version,components:process.versions},null,2)' > "$root/components.json"
node packaging/spdx.mjs "$root"
(cd "$root" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$stage/files"
mv "$stage/files" "$root/FILES.sha256"
archive=$stage/EspVex-linux-x64.tar.gz
tar czf "$archive" -C "$stage" EspVex
echo "$archive"
