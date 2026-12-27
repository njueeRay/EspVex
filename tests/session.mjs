import assert from 'node:assert/strict'
import {Image} from '../drivers/cosim.mjs'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
import {sha} from '../sdk/base.mjs'
import {routeEvent} from '../web/events.mjs'
import {selectPack} from '../sdk/packs.mjs'

function square(color){
 const pixels=Buffer.alloc(320*240*2)
 for(let y=104;y<136;y++)for(let x=144;x<176;x++)pixels.writeUInt16BE(color,2*(320*y+x))
 return sha(pixels)
}
const red=square(0xf800),green=square(0x07e0),blue=square(0x001f)
const [lamp,meter]=process.argv.slice(2)
assert(lamp)
for(const dir of [lamp,meter].filter(Boolean)){
 const w=new Workbench()
 register(w,dir)
 try{
   let s
   for(let n=0;n<10;n++){
     s=await w.boot('szp.session')
     if(!n)console.log(s.frame,s.visible,s.pixels,s.diagnostic,s.uart.slice(-140))
     assert.equal(s.frame,green)
     assert(s.visible&&s.spi&&s.pixels===1024&&!s.errors)
     assert(w.trace.read('i2c').events.some(e=>e.label.includes('0x19')))
     assert.equal(s.count,0)
   }
   await assert.rejects(w.step('sample',32768),/SAMPLE/)
   await assert.rejects(w.step('contact',[320,0]),/TOUCH_POINT/)
   const motion=dir===meter
   for(let i=0;i<300;i++){
     const args=motion?routeEvent('EV1 IMU '+(i%2?4096:-4096),s):[i%2?'up':'down']
     const prior=s
     s=await w.step(...args)
     assert.equal(s.count,i+1)
     assert(s.us>prior.us&&s.injectedUs===prior.us&&s.visible&&!s.errors)
     assert.equal(s.frame,i%2?(motion?blue:green):red)
     assert.equal(s.pixels,1024*(i+2))
   }
   assert.equal((await w.step('tick')).frame,s.frame)
   console.log('SESSION PASS',w.catalog[0].project,s.count,s.us)
 }finally{w.close()}
}
const pack=selectPack('szp-s3')
pack.spec.lines.select.activeLow=false
const w=new Workbench()
register(w,lamp,pack)
try{
 const s=await w.boot('szp.session')
 assert.equal(s.diagnostic,'LCD_DESELECTED')
 assert.equal(s.pixels,0)
}finally{w.close()}
console.log('SESSION FAULT PASS')

if(meter){
 for(const reason of ['io','imu','backlight','remove']){
   const board=selectPack('szp-s3'),work=new Workbench()
   if(reason==='backlight')board.spec.lines.backlight.activeLow=false
   if(['io','imu'].includes(reason))board.spec.parts.find(p=>p.id===reason).addr=0x33
   register(work,meter,board)
   try{
     const boot=work.boot('szp.session')
     if(reason==='io'||reason==='imu'){
       await assert.rejects(boot,reason==='io'?/I2C_NACK 0x19/:/I2C_NACK 0x6a/)
     }else{
       const state=await boot
       assert.equal(state.frame,green)
       if(reason==='remove')await assert.rejects(work.step('off'),/I2C_NACK 0x6a/)
       else{
         assert.equal(state.visible,false)
         assert.equal(state.diagnostic,'LCD_HIDDEN')
       }
     }
   }finally{work.close()}
 }
 console.log('SESSION DIAGNOSTICS PASS')
}

// Controlled stalled guest. No OS processes, no firmware-side log synchronization.
const stalled={us:0,e:{faulted:()=>false,needs_restart:()=>false,run_batch(){}}}
assert.throws(()=>Image.prototype.until.call(stalled,()=>false,10,5),/TIMEOUT/)
const wrong=selectPack('szp-s3')
wrong.board.adapter='replay'
assert.throws(()=>register(new Workbench(),lamp,wrong),/PACK_IMAGE/)
console.log('SESSION BUDGET PASS')
