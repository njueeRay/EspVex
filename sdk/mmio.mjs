import {requireThat as check} from './base.mjs'

const word=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff
const aligned=n=>word(n)&&!(n&3)

// Synchronous, read-only guest address space. Never expose host buffers to sinks.
export class DmaWindow {
  #ram
  constructor(base,ram){
    check(word(base)&&Buffer.isBuffer(ram)&&base+ram.length<=2**32,'DMA_WINDOW')
    this.base=base
    this.#ram=ram
    Object.freeze(this)
  }
  contains(addr,size){
    return word(addr)&&word(size)&&addr>=this.base&&addr-this.base+size<=this.#ram.length
  }
  u32(addr){
    check(aligned(addr)&&this.contains(addr,4),'DMA_WORD')
    return this.#ram.readUInt32LE(addr-this.base)
  }
  copy(addr,size){
    check(this.contains(addr,size),'DMA_RANGE')
    return Buffer.from(this.#ram.subarray(addr-this.base,addr-this.base+size))
  }
}

// One bus per guest. A device owns a range and optionally one level interrupt.
// An observer receives writes only, leaving register semantics to the engine.
export class MmioBus {
  #routes=[]
  #busy=false
  #closed=false
  map({abi,id,base,size,irq,observe=false,device}){
    check(!this.#closed&&!this.#busy,'BUS_STATE')
    check(abi===1&&typeof id==='string'&&id.length>0,'MMIO_ABI')
    check(aligned(base)&&aligned(size)&&size>0&&base+size<=2**32,'MMIO_RANGE')
    check(typeof observe==='boolean'&&typeof device?.write==='function'&&
      (observe||typeof device.read==='function'),'MMIO_DEVICE')
    check(irq===undefined||(!observe&&word(irq)),'MMIO_IRQ')
    const end=base+size
    for(const r of this.#routes){
      check(id!==r.id&&device!==r.device&&(base>=r.end||end<=r.base),'MMIO_CONFLICT')
      check(irq===undefined||irq!==r.irq,'IRQ_CONFLICT')
    }
    this.#routes.push({id,base,end,irq,observe,device,level:false})
    return this
  }
  access(addr,value,host){
    check(!this.#closed&&!this.#busy,'BUS_STATE')
    check(aligned(addr),'MMIO_ADDRESS')
    const r=this.#routes.find(r=>addr>=r.base&&addr<r.end)
    check(r,'MMIO_UNMAPPED')
    this.#busy=true
    try{
      const offset=addr-r.base
      if(value===undefined){
        check(!r.observe,'MMIO_WRITE_ONLY')
        const result=r.device.read(offset)
        check(word(result),'MMIO_RESULT')
        return result
      }
      check(word(value),'MMIO_VALUE')
      if(r.irq!==undefined)check(typeof host?.irq==='function','IRQ_HOST')
      const level=r.device.write(offset,value,host?.dma)
      if(r.irq!==undefined){
        check(typeof level==='boolean','IRQ_LEVEL')
        if(level!==r.level){
          host.irq(r.irq,level)
          r.level=level
        }
      }else check(level===undefined,'MMIO_RESULT')
    }finally{this.#busy=false}
  }
  close(){
    check(!this.#busy,'BUS_STATE')
    this.#closed=true
    this.#routes.length=0
  }
}

// Replay is also a contract test for adapters. No guest or WASM required.
export function replay(bus,ops,dma){
  const events=[]
  const host={dma,irq:(line,level)=>events.push(['irq',line,level])}
  for(const op of ops){
    check(Array.isArray(op)&&(op.length===1||op.length===2&&op[1]!==undefined),'MMIO_OP')
    const v=bus.access(op[0],op[1],host)
    if(v!==undefined)events.push(['read',op[0],v])
  }
  return events
}
