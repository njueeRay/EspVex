// Optional acceptance sweep. Measure delivery and application polling separately.
import assert from 'node:assert/strict'
import {Image} from '../drivers/cosim.mjs'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
const [build]=process.argv.slice(2)
assert(build)
const original=Image.prototype.advance
let current,polled=false
const seen=new WeakSet()
Image.prototype.advance=function(...args){
 current=this
 if(!seen.has(this)){
   seen.add(this)
   const transfer=this.devices.i2c
   this.devices.i2c=(addr,...a)=>{
     const answer=transfer(addr,...a)
     if(addr===0x38&&answer.data?.[0]===1)polled=true
     return answer
   }
 }
 return original.apply(this,args)
}
const w=new Workbench()
register(w,build,undefined,{media:true})
try{
 for(const recording of [false,true])for(const ms of [50,100,250]){
   const result={recording,ms,sent:0,read:0,click:0,visible:0}
   let s,started,previous
   for(let i=0;i<100;i++){
     if(!s||recording&&s.us-started>1350000){
       s=await w.boot('szp.session')
       started=s.us
       if(recording){
         await w.step('contact',[160,203],100000)
         s=await w.step('release',undefined,120000)
         assert.match(s.uart,/view Recording/)
       }
       previous=0
     }
     // Dephase the pulse without changing the requested hold time.
     await w.step('tick',undefined,1000+(i*7013)%30000)
     polled=false
     s=await w.step('contact',[160,149],ms*1000)
     result.sent++
     result.read+=+polled
     s=await w.step('release',undefined,90000)
     const count=current.log.split('row3 click '+Number(recording)).length-1
     if(count>previous)result.click++
     previous=count
     result.visible+=+(s.visible&&s.errors===0)
   }
   console.log('WINDOW',JSON.stringify(result))
   assert.equal(result.visible,100)
   assert.equal(result.sent,100)
   assert.ok(result.click<=result.read)
 }
}finally{w.close();Image.prototype.advance=original}
