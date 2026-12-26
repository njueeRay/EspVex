import {requireThat as check,sha} from '../sdk/base.mjs'
// Optional in-memory extension of exactly esp-emu 1.6.0. No firmware edits.
// Function and layout IDs below are private to this one host ABI.
const pack=(...a)=>Buffer.concat(a.map(x=>Buffer.from(x)))
const leb=n=>n<128?[n]:[128|n&127,...leb(n>>>7)]
const vec=b=>pack(leb(b.length),b)
const constant=x=>[65,...leb(x)] // positive addresses ending with a clear sign bit

export function range(addr,size){
  return [32,1,...constant(addr),107,...constant(size),73]
}
export function extendHost(wasm,hook,write,read){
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
        if(i===write||i===read){
          const locals=u()
          for(let j=0;j<locals;j++){u();u()}
          bodies.push(vec(pack(wasm.subarray(start,p),hook(i===read),wasm.subarray(p,next))))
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
export const trampoline=new WebAssembly.Module(Uint8Array.from([0,97,115,109,1,0,0,0,1,9,1,96,4,127,127,127,127,1,127,2,7,1,1,120,1,120,0,0,7,5,1,1,120,0,0]))
