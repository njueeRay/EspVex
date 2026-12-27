#!/usr/bin/env bash
set -euo pipefail
archive=$(bash packaging/linux.sh)
dir="$(dirname "$archive")/独立 安装"
mkdir "$dir"
tar xzf "$archive" -C "$dir"
export XDG_DATA_HOME="$PWD/$dir/data"
export ESPVEX_PORT=42976 ESPVEX_IDLE_SECONDS=2
(
 cd "$dir/EspVex"
 sha256sum --quiet -c FILES.sha256
 chmod -R a-w .
 trap 'chmod -R u+w .' EXIT
 ./espvex board create ../lab-s3 szp-s3
 ./espvex board install ../lab-s3
 ./espvex test --board lab-s3 | grep 'REPLAY PASS'
 ./espvex board report lab-s3 | ./node -e "const r=JSON.parse(require('fs').readFileSync(0));if(!r.ok||r.lastStep!==19||r.lastOperation!=='line')process.exit(1)"
 ./espvex board export lab-s3 ../copy.json
 cmp ../lab-s3/board.json ../copy.json
 ./espvex board remove lab-s3
 ./node -e "const f=require('fs'),p=JSON.parse(f.readFileSync('../copy.json'));p.board.expect[1]='wrong';f.writeFileSync('../bad.json',JSON.stringify(p))"
 if ./espvex board report ../bad.json > ../failure.json; then exit 1; fi
 ./node -e "const s=require('fs').readFileSync('../failure.json','utf8'),r=JSON.parse(s);if(r.error!=='PACK_ASSERT'||r.lastStep!==1||s.includes('bad.json'))process.exit(1)"
 ./espvex doctor
 ./espvex doctor --json | ./node -e "const d=JSON.parse(require('fs').readFileSync(0));if(!d.ok||d.runtime!=='missing')process.exit(1)"
 mkdir -p "$XDG_DATA_HOME/espvex/.local/runtime"
 echo invalid > "$XDG_DATA_HOME/espvex/.local/runtime/package.json"
 ./espvex doctor --verbose --json | grep '"runtime":"modified"'
 if ./espvex install README.md; then exit 1; fi
 grep invalid "$XDG_DATA_HOME/espvex/.local/runtime/package.json"
 if ./espvex doctor firmware; then exit 1; fi
 ./espvex examples | grep media
 ./espvex test | grep 'PARALLEL PASS'
 if ./espvex unknown; then exit 1; fi
 test "$(./espvex --version)" = "$(cat app/VERSION)"
 test -f app/examples/media/main/media.c
 test -f app/examples/voice/main/app.c
 test -f app/examples/gui/panel.c
 test -f app/tests/fetch-lvgl.mjs
 echo preserved > "$XDG_DATA_HOME/espvex/.local/active.json"
 (cd app && ../node tests/fabric.mjs && ../node tests/parallel.mjs)
 file=$PWD/app/plugins/thermometer.json
 if [[ ${ESPVEX_UPGRADE:-0} == 1 ]]; then
   mkdir ../previous
   old=../previous/EspVex/espvex
   gh release download v0.14.0 -R njueeRay/EspVex -p EspVex-0.14.0-linux-x64.tar.gz -O ../previous/archive
   echo '130034bf34b64fafcc5b51068fb1b8b560261e16769ba09e13914ae0285c0897  ../previous/archive' | sha256sum -c -
   tar xzf ../previous/archive -C ../previous
   "$old" board create ../old-szp szp-s3
   "$old" board install ../old-szp
   ./espvex test --board old-szp
   "$old" test --board old-szp
   "$old" board remove old-szp
   "$old" plugin install "$file" "$(sha256sum "$file"|cut -d' ' -f1)"
   ./espvex plugin list | grep virtual.temp
   ./espvex board install ../lab-s3
   "$old" plugin list | grep virtual.temp
   "$old" plugin remove virtual.temp
   ./espvex test --board lab-s3
   ./espvex board remove lab-s3
   echo 'LINUX ROLLBACK PASS'
 fi
 ./espvex plugin install "$file" "$(sha256sum "$file"|cut -d' ' -f1)"
 ./espvex plugin list | grep virtual.temp
 ./espvex plugin remove virtual.temp
 for i in 1 2; do
   timeout 20 ./espvex &
   pid=$!
   for n in {1..30};do
     if curl -sf http://127.0.0.1:42976/studio >/dev/null;then break;fi
     sleep .2
   done
   ./node - <<'JS'
const assert=require('node:assert/strict')
;(async()=>{
 const url='http://127.0.0.1:42976'
 const spec=await (await fetch(url+'/mixed.json')).json()
 const steps=[['i2c','ctrl',80,'0012',0],['i2c','ctrl',80,'00',1],['i2c','aux',80,'00',1],['disconnect','settings',true],['i2c','ctrl',80,'00',1],['disconnect','settings',false],['i2c','ctrl',80,'00',1]]
 const r=await fetch(url+'/fabric',{method:'POST',headers:{origin:url,'Content-Type':'application/json'},body:JSON.stringify({spec,steps})})
 assert.deepEqual((await r.json()).results.map(x=>x.trim()),['ACK','ACK 12','ACK ff','OFF','NACK','ON','ACK 12'])
})()
JS
   wait "$pid"
 done
 test ! -e app/.local
 grep preserved "$XDG_DATA_HOME/espvex/.local/active.json"
 test -z "$(find "$XDG_DATA_HOME/espvex" -name 'run.*' -print -quit)"
)
sha256sum "$archive" > "$archive.sha256"
echo "LINUX PACKAGE PASS $archive"
