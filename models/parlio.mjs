import {requireThat as check} from '../sdk/base.mjs'
import {DmaWindow} from '../sdk/mmio.mjs'

// C6 PARL_IO TX, byte-aligned finite transfers. DMA descriptors are in HP SRAM.
// The caller owns RAM and routes level IRQ 63 via the interrupt matrix.
const START=1<<19, EOF=4, SRAM=0x40800000
export class ParlioTx {
  constructor(sink){
    this.sink=sink
    this.regs=new Uint32Array(256)
    this.channels=Array.from({length:3},()=>({}))
    this.count=0
  }
  dma(offset,value){
    const ch=this.channels[Math.floor((offset-0xd0)/0xc0)]
    if(!ch)return
    switch((offset-0xd0)%0xc0){
      case 0: if(value&1)ch.head=0;break
      case 48: ch.peripheral=value&63;ch.head=0;break
      case 16:
        if(ch.peripheral!==9)return
        if(value&0x100000)ch.head=0
        if(value&0x200000)ch.head=SRAM+(value&0xfffff)
        break
    }
  }
  read(offset){
    if(offset===16)return this.channels.some(c=>c.head)?0x80000000:0
    if(offset===28)return this.regs[5]&this.regs[6]
    return this.regs[offset/4]
  }
  write(offset,value,ram){
    const r=this.regs,old=r[2]
    if(offset===32)r[6]&=~value
    else if([8,12,20].includes(offset))r[offset/4]=value
    if(offset===8 && value&START && !(old&START)){
      const active=this.channels.filter(c=>c.head)
      check(active.length===1,'PARLIO_CHANNEL')
      const bytes=(value>>>2)&65535
      const window=Buffer.isBuffer(ram)?new DmaWindow(SRAM,ram):ram
      const data=payload(window,active[0].head,bytes)
      active[0].head=0
      this.sink(data,{config:value})
      this.count++
      r[6]|=EOF
    }
    return !!(this.read(28)&EOF)
  }
}

function payload(ram,addr,bytes){
  check(bytes>0,'PARLIO_LENGTH')
  const seen=new Set(),parts=[]
  for(;;){
    check(ram?.contains(addr,12) && !(addr&3) && !seen.has(addr),'PARLIO_DESCRIPTOR')
    seen.add(addr)
    const ctrl=ram.u32(addr),len=(ctrl>>>12)&4095
    const p=ram.u32(addr+4)
    check(ctrl>>>31 && len>0 && len<=(ctrl&4095) && ram.contains(p,len),'PARLIO_BUFFER')
    parts.push(ram.copy(p,len))
    bytes-=len
    if(ctrl&0x40000000)break
    check(bytes>0,'PARLIO_EOF')
    addr=ram.u32(addr+8)
  }
  check(bytes===0,'PARLIO_LENGTH')
  return parts.length===1?parts[0]:Buffer.concat(parts)
}
