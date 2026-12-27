// Optional acceptance sweep. Measure delivery and application polling separately.
import assert from 'node:assert/strict'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
const [build]=process.argv.slice(2)
assert(build)
const w=new Workbench()
register(w,build,undefined,{media:true})
try{
 for(const recording of [false,true])for(const ms of [50,100,250]){
   const result={recording,ms,sent:0,read:0,click:0,visible:0}
   let s,started
   for(let i=0;i<100;i++){
     if(!s||recording&&s.us-started>1350000){
       s=await w.boot('szp.session')
       started=s.us
       if(recording){
         await w.step('contact',[160,203],100000)
         s=await w.step('release',undefined,120000)
         assert.match(s.uart,/view Recording/)
       }
     }
     // Dephase the pulse without changing the requested hold time.
     await w.step('tick',undefined,1000+(i*7013)%30000)
     s=await w.step('contact',[160,149],ms*1000)
     result.sent++
     result.read+=Number(s.interaction.reads>0)
     s=await w.step('release',undefined,90000)
     assert.ok([0,1].includes(s.interaction.clicks))
     result.click+=s.interaction.clicks
     result.visible+=+(s.visible&&s.errors===0)
   }
   console.log('WINDOW',JSON.stringify(result))
   assert.equal(result.visible,100)
   assert.equal(result.sent,100)
   assert.equal(result.click,result.read)
   if(ms>=100)assert.equal(result.click,100)
 }
}finally{w.close()}
