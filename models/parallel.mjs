import {requireThat as check} from '../sdk/base.mjs'

const pairs=Uint8Array.from({length:256},(_,v)=>((v>>3)&2)|(v&1))
// Decode MSB-first parallel samples with one serial data lane.
export function serialLane(bytes,width=4,lane=0){
 check([1,2,4,8].includes(width)&&Number.isInteger(lane)&&lane>=0&&lane<width,'PARALLEL_LANE')
 check(bytes instanceof Uint8Array&&bytes.length%width===0,'PARALLEL_LENGTH')
 const out=Buffer.alloc(bytes.length/width)
 if(width===4&&lane===0){
   for(let i=0,j=0;i<bytes.length;i+=4,j++){
     out[j]=pairs[bytes[i]]<<6|pairs[bytes[i+1]]<<4|pairs[bytes[i+2]]<<2|pairs[bytes[i+3]]
   }
   return out
 }
 let bit=0
 for(const b of bytes)for(let shift=8-width+lane;shift>=0;shift-=width){
   out[bit>>3]|=((b>>shift)&1)<<(7-(bit&7))
   bit++
 }
 return out
}

// Two LSB-first pins, low/high clock pair per bit. Data must be stable
// through the rising edge. One logical byte occupies four DMA bytes.
export function clockedLane(bytes){
 check(bytes instanceof Uint8Array&&bytes.length%4===0,'PARALLEL_LENGTH')
 const result=Buffer.alloc(bytes.length/4)
 for(let i=0;i<bytes.length;i++){
   const v=bytes[i]
   check((v&0xaa)===0x88&&((v^(v>>2))&0x11)===0,'PARALLEL_CLOCK')
   result[i>>2]|=(((v&1)<<1)|((v>>4)&1))<<(6-2*(i%4))
 }
 return result
}

// Transport-neutral DCS sink. Sample all control signals at transfer time.
export class DisplayLink{
 constructor(panel,level){this.panel=panel;this.level=level;this.transfers=0}
 send(bytes){
   const {cs,dc,reset,backlight}=this.level()
   check([cs,dc,reset,backlight].every(x=>typeof x==='boolean'),'CONTROL_LEVEL')
   this.panel.control(reset,backlight)
   if(cs||!reset)return false
   check(bytes instanceof Uint8Array&&bytes.length>0,'PAYLOAD')
   this.panel.spi(dc,bytes)
   this.transfers++
   return true
 }
}
