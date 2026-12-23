import net from 'node:net'
import fs from 'node:fs'
import {initSync,WasmEmulator} from '../.local/runtime/pkg/esp_emu.js'
import {attach} from '../sdk/rsp.mjs'
import {bundle} from '../sdk/projects.mjs'
import {inspect} from '../sdk/index.mjs'
import {read,sha,requireThat as check} from '../sdk/base.mjs'

const active=process.argv[2]?null:read(new URL('../.local/active.json',import.meta.url)).current
function frozen(){
 const bin=fs.readFileSync(new URL('../.local/images/'+active.key+'.bin',import.meta.url))
 const manifest=inspect(bin),elf=active.elf
 check(sha(fs.readFileSync(elf))===bin.subarray(manifest.appOffset+176,manifest.appOffset+208).toString('hex'),'ELF_MISMATCH')
 return {elf,bin,manifest}
}
const {elf,bin,manifest}=active?frozen():bundle(process.argv[2])
check(!active||active.digest===manifest.digest,'STALE_ELF')
check(['esp32c3','esp32c6'].includes(manifest.chip),'RV32_ONLY')
const port=Number(process.env.ESPVEX_GDB_PORT||43331)
check(Number.isInteger(port)&&port>1024&&port<65536,'PORT')
const wasm=fs.readFileSync(new URL('../.local/runtime/pkg/esp_emu_bg.wasm',import.meta.url))
check(sha(wasm)==='a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5','ENGINE')
initSync({module:wasm})
const cpu=new WasmEmulator(manifest.chip)
cpu.load_default_rom()
cpu.set_boot_from_rom(true)
cpu.load_firmware(bin)
const inputs=manifest.project==='edge_probe'&&manifest.chip==='esp32c3'?[4,5]:[]
for(const pin of inputs)cpu.gpio_set_input(pin,false)
let used=false
const server=net.createServer(socket=>{
 if(used)return socket.destroy()
 used=true
 server.close()
 socket.setNoDelay(true)
 socket.setTimeout(300000,()=>socket.destroy())
 socket.on('error',e=>console.error(e.message))
 socket.on('close',()=>cpu.free())
 attach(socket,cpu,inputs)
})
server.listen(port,'127.0.0.1',()=>console.log('ELF',elf,'\nTarget 127.0.0.1:'+port))
setTimeout(()=>{if(!used){server.close();cpu.free()}},300000).unref()
