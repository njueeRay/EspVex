import {requireThat as check} from '../sdk/base.mjs'
import {DmaWindow} from '../sdk/mmio.mjs'
import {c6} from './c6-devices.mjs'

import {range,trampoline,extendHost} from './wasm-host.mjs'
const {tx:base,gdma}=c6
function hook(read){
  // call_indirect through a second table, signature (direction, machine, address, value) -> i32
  const call=[65,+read,32,0,32,1,...(read?[65,0]:[32,2]),65,0,17,9,1]
  return [...range(base,1024),...(read?[]:[...range(gdma,1024),114]),4,64,
    ...call,...(read?[15]:[26,...range(base,1024),4,64,15,11]),11]
}
export const extendC6=wasm=>extendHost(wasm,hook,116,173)
export function bindC6(engine){
  let bus
  const hosts=new WeakMap()
  function access(read,p,a,v){
    if(!bus)return 0
    if(read)return bus.access(a)
    if(a>=gdma){bus.access(a,v>>>0);return 0}
    // Growth detaches old views. A reset may also move SRAM without growth.
    const memory=engine.memory.buffer
    let host=hosts.get(bus)
    const m=host?.m.buffer===memory?host.m:Buffer.from(memory)
    const ptr=m.readUInt32LE(p+62428)
    check(ptr>0&&ptr+12<=m.length&&m.readUInt32LE(ptr+8)===c6.bytes,'C6_SRAM_LAYOUT')
    const start=m.readUInt32LE(ptr+4)
    check(start>0&&start+c6.bytes<=m.length,'C6_SRAM_RANGE')
    if(host?.m!==m||host.p!==p||host.start!==start){
      const dma=new DmaWindow(c6.sram,m.subarray(start,start+c6.bytes))
      host={m,p,start,dma,irq:(line,level)=>engine.irq(p,line,+level)}
      hosts.set(bus,host)
    }
    bus.access(a,v>>>0,host)
    return 0
  }
  engine.bus.set(0,new WebAssembly.Instance(trampoline,{x:{x:access}}).exports.x)
  return (session,run,count)=>{
    check(!bus,'NESTED_C6')
    bus=session
    try{return run(count)}finally{bus=undefined}
  }
}
