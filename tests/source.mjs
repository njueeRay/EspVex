import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {bundle} from '../sdk/projects.mjs'
const [dir,chip]=process.argv.slice(2)
const {elf,manifest}=bundle(dir)
assert.equal(manifest.chip,chip)
assert.equal(manifest.project,'edge_probe')
const tool=chip==='esp32s3'?'xtensa-esp32s3-elf-gdb':'riscv32-esp-elf-gdb'
const commands=['set remotetimeout 110','set pagination off',
 'target remote 127.0.0.1:'+(process.env.ESPVEX_GDB_PORT||43331),
 'break edge.c:16','continue','print sum','print value','info registers pc',
 'monitor input 4 1','continue','print sum','print value','info registers pc','stepi','info registers pc','detach']
const r=spawnSync(tool,['-nx','-batch','-iex','set auto-load off',elf,...commands.flatMap(c=>['-ex',c])],
 {encoding:'utf8',timeout:220000,windowsHide:true})
if(r.error)throw r.error
console.log(r.stdout,r.stderr)
assert.equal(r.status,0)
assert.equal(r.stdout.match(/Breakpoint 1, app_main \(\) at .*edge\.c:16/g)?.length,2)
assert.deepEqual([...r.stdout.matchAll(/^\$\d+ = (\d+)/gm)].map(m=>+m[1]),[0,0,1,1])
const pcs=[...r.stdout.matchAll(/^pc\s+(0x\w+)/gm)].map(m=>Number(m[1]))
assert.equal(pcs.length,3)
assert.equal(pcs[0],pcs[1])
assert.notEqual(pcs[1],pcs[2])
console.log('SOURCE PASS',chip,manifest.digest,pcs)
