import {initSync,WasmEmulator} from '../.local/runtime/pkg/esp_emu.js'
import fs from 'node:fs'
import {sha,requireThat as check} from '../sdk/base.mjs'
const wasm=fs.readFileSync(new URL('../.local/runtime/pkg/esp_emu_bg.wasm',import.meta.url))
check(sha(wasm)==='a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5','ENGINE')
initSync({module:wasm})

export const gpio=trace=>({
 abi:1,capabilities:['gpio','uart'],
 validate(b,info){
   check(b.chip==='esp32c3'&&[4,5].includes(b.pins.a)&&[4,5].includes(b.pins.b)&&b.pins.led===6&&Object.keys(b.pins).length===3&&b.capabilities.length===2,'WIRING')
   if(info)check(info.project==='edge_probe','PROTOCOL')
 },
 create(b,info,bin){
   let e,log='',last='off'
   function sample(){
     const start=performance.now(),deadline=Number(e.emulated_us())+3000000
     let m
     do{
       check(!e.faulted()&&!e.needs_restart(),'GUEST_FAULT')
       check(performance.now()-start<15000&&Number(e.emulated_us())<deadline,'TIMEOUT')
       log=(log+(e.run_batch(12000)||'')).slice(-8192)
       m=log.match(/EDGE value=(\d+) sum=(\d+)\r?\n/)
     }while(!m)
     const [out,,enabled]=e.gpio_state(),mask=1<<b.pins.led
     const result={value:+m[1],sum:+m[2],output:Number(!!(out&mask)),enabled:!!(enabled&mask),us:Number(e.emulated_us()),uart:log.slice(-240)}
     trace.record(result.us,'uart',m[0])
     trace.record(result.us,'gpio','GPIO'+b.pins.led,result.output)
     log=''
     return result
   }
   return {
     boot(){
       e=new WasmEmulator(b.chip)
       e.load_default_rom()
       e.set_boot_from_rom(true)
       e.load_firmware(bin)
       const input=e.gpio_set_input.bind(e)
       e.gpio_set_input=(pin,value)=>{
         trace.record(Number(e.emulated_us()),'gpio','GPIO'+pin,value)
         input(pin,value)
       }
       for(const pin of [b.pins.a,b.pins.b])e.gpio_set_input(pin,false)
       return sample()
     },
     step(action){
       check(['a','b','off'].includes(action),'ACTION')
       check(action!==last,'NO_TRANSITION')
       last=action
       for(const key of ['a','b'])e.gpio_set_input(b.pins[key],key===action)
       return sample()
     },
     close(){e?.free();e=null}
   }
 }
})
