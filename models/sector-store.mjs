import {requireThat as check} from '../sdk/base.mjs'

// Deterministic durability boundary. Disconnect and power loss are independent.
// Each valid write or flush consumes one sequence number, including failed ops.
export class SectorStore {
  #data
  #dirty=new Map()
  #fault
  #seq=0
  #powered=true
  #buffered
  constructor({sectors=1024,buffered=false}={}){
    check(Number.isInteger(sectors)&&sectors>0&&sectors<=8192,'SECTORS')
    check(typeof buffered==='boolean','BUFFERED')
    this.#buffered=buffered
    this.#data=Buffer.alloc(sectors*512,255)
  }
  get status(){
    return {sequence:this.#seq,powered:this.#powered,dirty:this.#dirty.size,armed:!!this.#fault}
  }
  arm({at,phase,effect,sector,prefix}={}){
    check(this.#powered&&!this.#fault,'FAULT_STATE')
    check(Number.isSafeInteger(at)&&at>this.#seq,'FAULT_SEQUENCE')
    if(effect==='tear'){
      check(this.#buffered&&phase==='flush'&&Number.isInteger(sector)&&sector>=0&&sector<this.#data.length/512&&
        Number.isInteger(prefix)&&prefix>0&&prefix<512,'FAULT_PLAN')
    }else check(['before','after'].includes(phase)&&['error','cut'].includes(effect),'FAULT_PLAN')
    this.#fault={at,phase,effect,sector,prefix}
  }
  #apply(phase){
    const plan=this.#fault
    if(plan?.at!==this.#seq||plan.phase!==phase)return
    this.#fault=undefined
    if(plan.effect==='cut'){
      this.cut()
      throw Error('POWER_LOSS')
    }
    throw Error('MEDIA_IO')
  }
  #begin(flush){
    const plan=this.#fault
    if(plan?.effect==='tear'&&plan.at===this.#seq+1){
      check(flush&&this.#dirty.has(plan.sector),'TEAR_TARGET')
      this.#seq++
      // Model only the selected sector reaching media. Other dirty data is lost.
      this.#dirty.get(plan.sector).copy(this.#data,plan.sector*512,0,plan.prefix)
      this.cut()
      throw Error('POWER_LOSS')
    }
    this.#seq++
    this.#apply('before')
  }
  block(i,data){
    check(this.#powered,'MEDIA_POWERED_OFF')
    check(Number.isInteger(i)&&i>=0&&i<this.#data.length/512,'SECTOR')
    if(data!==undefined){
      check((data instanceof Uint8Array||Array.isArray(data))&&data.length===512,'BLOCK_SIZE')
      this.#begin(false)
      if(this.#buffered)this.#dirty.set(i,Buffer.from(data))
      else this.#data.set(data,i*512)
      this.#apply('after')
    }
    return Buffer.from(this.#dirty.get(i)??this.#data.subarray(i*512,i*512+512))
  }
  flush(){
    check(this.#powered,'MEDIA_POWERED_OFF')
    this.#begin(true)
    for(const [i,data] of this.#dirty)this.#data.set(data,i*512)
    this.#dirty.clear()
    this.#apply('after')
  }
  cut(){
    this.#dirty.clear()
    this.#fault=undefined
    this.#powered=false
  }
  restart(){this.cut();this.#powered=true}
}
