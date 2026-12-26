import {extendHost,range,trampoline} from './wasm-host.mjs'
import {requireThat as check} from '../sdk/base.mjs'

// ESP-IDF esp32s3 spi_reg.h and gpio_reg.h. Passive FIFO write observation.
// The emulator still handles completion and interrupts.
const spi=0x60025000,gpio=0x60004000
function hook(read){
 if(read)return []
 return [...range(spi,1024),...range(gpio,1024),114,4,64,
   65,0,32,0,32,1,32,2,65,0,17,9,1,26,11]
}
export function extendSPI(wasm){return extendHost(wasm,hook,145)}
export function bindSPI(engine){
 let active,failure
 const write=(_read,_p,addr,value)=>{
   // Do not unwind into a borrowed wasm-bindgen instance.
   if(!failure)try{active?.(addr,value>>>0)}catch(err){failure=err}
   return 0
 }
 engine.bus.set(0,new WebAssembly.Instance(trampoline,{x:{x:write}}).exports.x)
 return (observe,run,count)=>{
   check(!active,'NESTED_SPI')
   active=observe
   try{
     const result=run(count)
     if(failure)throw failure
     return result
   }finally{active=failure=undefined}
 }
}

export function spi3(output){
 let high=0,user=0,bits=0
 const fifo=Buffer.alloc(64)
 return (addr,value)=>{
   const offset=addr-spi
   if(addr===gpio+16)high=value
   else if(addr===gpio+20)high|=value
   else if(addr===gpio+24)high&=~value
   else if(offset===16)user=value
   else if(offset===28)bits=(value&0x3ffff)+1
   else if(offset>=0x98&&offset<0xd8)fifo.writeUInt32LE(value,offset-0x98)
   else if(offset===0&&(value&1<<24)&&(user&1<<27)){
     check(bits>0&&bits<=512&&bits%8===0,'SPI_FIFO_LENGTH')
     output(Buffer.from(fifo.subarray(0,bits/8)),BigInt(high>>>0)<<32n)
   }
 }
}
