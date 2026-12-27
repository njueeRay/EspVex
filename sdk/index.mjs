import {chips,requireThat as check,sha} from './base.mjs'
import {inspect} from './firmware.mjs'
export {inspect,assemble} from './firmware.mjs'
export {discover} from './idf.mjs'
export {MmioBus,DmaWindow,replay} from './mmio.mjs'
export {run} from './matrix.mjs'
export {expand} from './matrix.mjs'

const name=x=>typeof x==='string'&&/^[a-z][a-z0-9.-]{0,47}$/.test(x)
const fields=['abi','id','chip','driver','pins','capabilities']
export function board(value){
 check(value&&value.abi===1,'ABI')
 check(Object.keys(value).every(k=>fields.includes(k))&&name(value.id)&&name(value.driver),'DESCRIPTOR')
 check(Object.hasOwn(chips,value.chip)&&typeof value.chip==='string','CHIP')
 const {pins,capabilities}=value
 check(pins&&typeof pins==='object'&&!Array.isArray(pins)&&Object.keys(pins).every(k=>/^[a-zA-Z][a-zA-Z0-9_]*$/.test(k)),'PIN_NAME')
 const numbers=Object.values(pins)
 check(numbers.length&&numbers.every(n=>Number.isInteger(n)&&n>=0&&n<=chips[value.chip].max)&&new Set(numbers).size===numbers.length,'PIN_RANGE_OR_ALIAS')
 check(Array.isArray(capabilities)&&capabilities.length&&capabilities.every(name)&&new Set(capabilities).size===capabilities.length,'CAPABILITIES')
 return Object.freeze({...value,pins:Object.freeze({...pins}),capabilities:Object.freeze([...capabilities])})
}

export class Platform {
 #drivers=new Map()
 #boards=new Map()
 #live=0
 get active(){return this.#live}
 use(id,driver){
   check(name(id)&&!this.#drivers.has(id)&&driver.abi===1&&['create','validate'].every(k=>typeof driver[k]==='function')&&Array.isArray(driver.capabilities),'DRIVER')
   this.#drivers.set(id,driver)
   return this
 }
 add(descriptor){
   const b=board(descriptor),d=this.#drivers.get(b.driver)
   check(!this.#boards.has(b.id),'DUPLICATE')
   check(d&&b.capabilities.every(k=>d.capabilities.includes(k)),'UNSUPPORTED')
   d.validate(b)
   this.#boards.set(b.id,b)
   return this
 }
 list(){return [...this.#boards.values()]}
 bind(id,firmware){
   const b=this.#boards.get(id)
   check(b,'UNKNOWN_BOARD')
   check(Buffer.isBuffer(firmware.bin)&&firmware.bin.length<=16777216,'BIN')
   const bin=Buffer.from(firmware.bin),info=Object.freeze(inspect(bin))
   check(info.chip===b.chip,'CHIP_MISMATCH')
   check(info.digest===firmware.digest&&info.project===firmware.project,'IDENTITY')
   const d=this.#drivers.get(b.driver)
   d.validate(b,info)
   return {b,info,bin,d}
 }
 async open(id,firmware){
   const {b,info,bin,d}=this.bind(id,firmware)
   const device=d.create(b,info,bin)
   let busy=false,closed=false
   this.#live++
   const close=()=>{
     check(!busy,'BUSY')
     if(!closed){closed=true;device.close();this.#live--}
   }
   try {
     const initial=await device.boot()
     return {initial,info,boardSha:sha(JSON.stringify(b)),close,
       snapshot(){
         check(!closed&&!busy,'UNAVAILABLE')
         return device.snapshot?.()
       },
       async step(action,input,duration){
         check(!closed,'CLOSED')
         check(!busy,'BUSY')
         busy=true
         try{return await device.step(action,input,duration)}
         catch(error){busy=false;close();throw error}
         finally{busy=false}
       }}
   } catch(error){close();throw error}
 }
}
