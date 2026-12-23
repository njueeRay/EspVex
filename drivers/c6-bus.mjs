import {requireThat as check,sha} from '../sdk/base.mjs'
import {DmaWindow} from '../sdk/mmio.mjs'
import {c6} from './c6-devices.mjs'

// Optional in-memory extension of exactly esp-emu 1.6.0. No firmware edits.
// Function and layout IDs below are private to this one host ABI.
const pack=(...a)=>Buffer.concat(a.map(x=>Buffer.from(x)))
const leb=n=>n<128?[n]:[128|n&127,...leb(n>>>7)]
const vec=b=>pack(leb(b.length),b)
const constant=x=>[65,...leb(x)] // positive addresses ending with a clear sign bit
const {tx:base,gdma}=c6
function range(addr,size){
  return [32,1,...constant(addr),107,...constant(size),73]
}
function hook(read){
  // call_indirect through a second table, signature (direction, machine, address, value) -> i32
  const call=[65,+read,32,0,32,1,...(read?[65,0]:[32,2]),65,0,17,9,1]
  return [...range(base,1024),...(read?[]:[...range(gdma,1024),114]),4,64,
    ...call,...(read?[15]:[26,...range(base,1024),4,64,15,11]),11]
}
export function extendC6(wasm){
  check(sha(wasm)==='a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5','ENGINE_MISMATCH')
  let p=8
  const u=()=>{const b=wasm[p++];return b&128?(b&127)|(u()<<7):b}
  const out=[wasm.subarray(0,8)]
  while(p<wasm.length){
    const id=u(),len=u(),end=p+len
    let b=wasm.subarray(p,end)
    if(id===4)b=pack([2],b.subarray(1),[112,0,1])
    if(id===7)b=pack([106],b.subarray(1),[3,98,117,115,1,1,3,105,114,113,0,...leb(852)])
    if(id===10){
      const n=u(),bodies=[leb(n)]
      for(let i=59;i<59+n;i++){
        const size=u(),start=p,next=p+size
        if(i===116||i===173){
          const locals=u()
          for(let j=0;j<locals;j++){u();u()}
          bodies.push(vec(pack(wasm.subarray(start,p),hook(i===173),wasm.subarray(p,next))))
        }else bodies.push(vec(wasm.subarray(start,next)))
        p=next
      }
      b=pack(...bodies)
    }
    out.push([id],vec(b))
    p=end
  }
  return pack(...out)
}

// Typed trampoline importing a JS function and exporting it for funcref.
const trampoline=new WebAssembly.Module(Uint8Array.from([0,97,115,109,1,0,0,0,1,9,1,96,4,127,127,127,127,1,127,2,7,1,1,120,1,120,0,0,7,5,1,1,120,0,0]))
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
