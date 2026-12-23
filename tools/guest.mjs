import fs from 'node:fs'
import {initSync,WasmEmulator} from '../.local/runtime/pkg/esp_emu.js'

import {bundle} from '../sdk/projects.mjs'
import {inspect} from '../sdk/index.mjs'
import {read,sha,requireThat as check} from '../sdk/base.mjs'

export function guest(build){
const active=build?null:read(new URL('../.local/active.json',import.meta.url)).current
function frozen(){
 const bin=fs.readFileSync(new URL('../.local/images/'+active.key+'.bin',import.meta.url))
 const manifest=inspect(bin),elf=active.elf
 check(sha(fs.readFileSync(elf))===bin.subarray(manifest.appOffset+176,manifest.appOffset+208).toString('hex'),'ELF_MISMATCH')
 return {elf,bin,manifest}
}
const {elf,bin,manifest}=active?frozen():bundle(build)
check(!active||active.digest===manifest.digest,'STALE_ELF')
check(['esp32c3','esp32c6','esp32s3'].includes(manifest.chip),'UNSUPPORTED_CHIP')
const wasm=fs.readFileSync(new URL('../.local/runtime/pkg/esp_emu_bg.wasm',import.meta.url))
check(sha(wasm)==='a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5','ENGINE')
initSync({module:wasm})
const cpu=new WasmEmulator(manifest.chip)
cpu.load_default_rom()
cpu.set_boot_from_rom(true)
cpu.load_firmware(bin)
const inputs=manifest.project==='edge_probe'?[4,5]:[]
for(const pin of inputs)cpu.gpio_set_input(pin,false)
// A one-instruction quantum during dual-core boot can starve the other CPU.
// Stop before app_main, then use exact CPU0 instruction stepping.
if(manifest.chip==='esp32s3'){
 const marker=process.env.ESPVEX_S3_BOOT_MARKER??'Pro cpu start user code'
 if(marker){
   let tail=''
   for(let i=0;i<4096&&!tail.includes(marker);i++){
     tail=(tail+cpu.run_batch(4096)).slice(-1024)
     if(cpu.faulted()||cpu.needs_restart())break
   }
   if(!tail.includes(marker)){cpu.free();throw Error('S3_BOOT_MARKER')}
 }
}
return {cpu,inputs,elf,manifest}
}
