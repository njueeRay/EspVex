import assert from 'node:assert/strict'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
import {routeEvent} from '../web/events.mjs'

// Whole landscape RGB565, including the label. Compare only after settling.
const widget='356d766324ab40377cd3970f89e52572155c6448848df1f6af300f3b390f1f0c'
const dragged='9fc909b1ee266879db944050bf0f86425dd3f62a3def511703d7cde3291d3a6f'
const home='6bff93008710f8c655a6a4e5d71a0d2800504ff119ef9d42347b7fab52e436d4'
const menu='633c560fc8c952e0136bf6846165f92b499a90b12e9a7678061a8dd269d068c1'
const saved='e2bdc3752c95db7a624a0ea48d1faaef98bc8afba62df64e974598f9c367c130'
const dirs=process.argv.slice(2)
assert.equal(dirs.length,2)
process.env.ESPVEX_TOUCH_NATIVE='1'
for(const [dashboard,dir] of dirs.entries()){
 const w=new Workbench()
 register(w,dir)
 let s
 async function step(...args){
   s=await w.step(...args)
   assert(s.visible&&!s.errors&&!s.diagnostic)
 }
 async function gesture(points){
   for(const [i,[x,y]] of points.entries()){
     const line='EV3 '+i+' '+i*50000+' TOUCH '+(i?'move':'down')+' '+(239-y)+' '+x
     await step(...routeEvent(line,s))
     assert.deepEqual(s.point,[x,y])
   }
   await step('release')
   assert.equal(s.point,null)
   for(let i=0;i<6;i++)await step('tick')
 }
 try{
   for(let n=0;n<10;n++){
     s=await w.boot('szp.session')
     assert(s.visible&&s.pixels===76800&&!s.errors&&s.native)
     assert.equal(s.frame,dashboard?home:widget)
     assert(w.trace.read('spi').events.some(e=>e.label.startsWith('DATA 12800 B')))
     await step('tick')
     if(dashboard){
       await gesture([[160,192]])
       assert.equal(s.frame,menu)
       assert(s.interaction.reads>0&&s.interaction.changed)
       assert.equal(s.interaction.clicks,1)
     }
     await gesture([[110,120],[155,120],[222,120]])
     if(dashboard){
       assert.notEqual(s.frame,menu)
       await gesture([[160,192]])
       assert.equal(s.frame,saved)
       assert.match(s.uart,/saved 81/)
       await step('power')
       assert.equal(s.cycles,1)
       assert(s.retained&&w.trace.epoch===1)
       assert.match(s.uart,/level 81/)
       assert.equal(s.frame,saved)
     }else{
       assert.equal(s.frame,dragged)
       assert(s.interaction.reads>0&&s.interaction.changed)
       assert.equal(s.interaction.clicks,null)
     }
   }
   console.log('GUI PASS',w.catalog[0].project,10,s.frame)
 }finally{w.close()}
}
