import {extendHost,range,trampoline} from './wasm-host.mjs'
import {requireThat as check} from '../sdk/base.mjs'
import {DmaWindow} from '../sdk/mmio.mjs'

// ESP-IDF esp32s3 spi_reg.h and gpio_reg.h. Passive FIFO write observation.
// The emulator still handles completion and interrupts.
const spi=0x60025000,gpio=0x60004000,gdma=0x6003f000
function hook(read){
 if(read)return []
 return [...range(spi,1024),...range(gpio,1024),114,...range(gdma,1024),114,4,64,
   65,0,32,0,32,1,32,2,65,0,17,9,1,26,11]
}
export function extendSPI(wasm){return extendHost(wasm,hook,145)}
export function bindSPI(engine){
 let active,failure
 const write=(_read,p,addr,value)=>{
   // Do not unwind into a borrowed wasm-bindgen instance.
   if(!failure)try{active?.(addr,value>>>0,()=>sram(engine,p))}catch(err){failure=err}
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

// Same pinned machine layout as C6, different SRAM base and capacity.
function sram(engine,p){
 const m=Buffer.from(engine.memory.buffer)
 const ptr=m.readUInt32LE(p+62428)
 check(ptr>0&&ptr+12<=m.length&&m.readUInt32LE(ptr+8)===0x80000,'S3_SRAM_LAYOUT')
 const start=m.readUInt32LE(ptr+4)
 check(start>0&&start+0x80000<=m.length,'S3_SRAM_RANGE')
 return new DmaWindow(0x3fc80000,m.subarray(start,start+0x80000))
}

export function gather(ram,ptr){
 const seen=new Set(),parts=[]
 let total=0
 for(;;){
   check(!seen.has(ptr)&&seen.size<64,'SPI_DMA_CHAIN')
   seen.add(ptr)
   const flags=ram.u32(ptr),data=ram.u32(ptr+4),next=ram.u32(ptr+8)
   const length=(flags>>>12)&4095
   total+=length
   check(flags>>>31&&length&&length<=(flags&4095)&&total<=32768,'SPI_DMA_LENGTH')
   parts.push(ram.copy(data,length))
   if(flags&0x40000000){
     check(!next,'SPI_DMA_TAIL')
     return Buffer.concat(parts,total)
   }
   check(next,'SPI_DMA_TRUNCATED')
   ptr=next
 }
}

export function spi3(output){
 let low=0,high=0,user=0,bits=0
 let dma=false,pending
 const channels=new Set()
 const fifo=Buffer.alloc(64)
 return (addr,value,window)=>{
   if(addr>=gdma&&addr<gdma+5*192){
     const channel=Math.floor((addr-gdma)/192),reg=(addr-gdma)%192
     if(reg===0xa8){
       if((value&63)===1)channels.add(channel)
       else channels.delete(channel)
     }
     if(reg===0x80&&channels.has(channel)&&(value&1<<21)){
       pending=undefined
       pending=gather(window(),0x3fc00000+(value&0xfffff))
     }
     return
   }
   const offset=addr-spi
   if(addr===gpio+4)low=value
   else if(addr===gpio+8)low|=value
   else if(addr===gpio+12)low&=~value
   else if(addr===gpio+16)high=value
   else if(addr===gpio+20)high|=value
   else if(addr===gpio+24)high&=~value
   else if(offset===16)user=value
   else if(offset===48)dma=!!(value&1<<28)
   else if(offset===28)bits=(value&0x3ffff)+1
   else if(offset>=0x98&&offset<0xd8)fifo.writeUInt32LE(value,offset-0x98)
   else if(offset===0&&(value&1<<24)&&(user&1<<27)){
     const levels=BigInt(high>>>0)<<32n|BigInt(low>>>0)
     if(dma){
       const tx=pending
       pending=undefined
       check(tx&&tx.length*8===bits,'SPI_DMA_SIZE')
       output(tx,levels)
     }else{
       check(bits>0&&bits<=512&&bits%8===0,'SPI_FIFO_LENGTH')
       output(Buffer.from(fifo.subarray(0,bits/8)),levels)
     }
   }
 }
}
