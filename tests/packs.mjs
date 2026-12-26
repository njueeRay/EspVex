import assert from 'node:assert/strict'
import fs from 'node:fs'
import {selectPack,validate,loadPack,installPack,removePack,listPacks,savePack} from '../sdk/packs.mjs'
for(const key of ['c3-mini','c6-display','szp-s3'])validate(selectPack(key))
assert.throws(()=>selectPack('../foo'),/PACK_ID/)
assert.throws(()=>removePack('szp-s3'),/PACK_RESERVED/)
assert.throws(()=>installPack(selectPack('c3-mini')),/PACK_RESERVED/)
for(const [change,error] of [
 [p=>delete p.spec.chip,/PACK_CHIP/],
 [p=>p.board.engine='wrong',/PACK_ABI/],
 [p=>p.board.id='con',/PACK_ID/],
 [p=>p.board.command='run',/PACK_FIELDS/],
 [p=>p.board.expect[0]='FAIL',/PACK_ASSERT/],
 [p=>p.spec.wiring.ctrl.sda=9,/GPIO_CONFLICT/],
 [p=>delete p.spec.wiring.ctrl.sda,/PACK_UNBOUND/],
 [p=>p.spec.parts[0].id='ctrl',/PACK_DUPLICATE/]
]){
 const p=selectPack('c3-mini')
 change(p)
 assert.throws(()=>validate(p),error)
}
const s=selectPack('szp-s3')
s.spec.lines.backlight.activeLow=false
assert.throws(()=>validate(s),/SZP_WIRING|PACK_ASSERT/)
fs.mkdirSync('.local',{recursive:true})
for(const key of ['c3-mini','c6-display']){
 const p=selectPack(key)
 const dir=fs.mkdtempSync('.local/pack-')
 const id=p.board.id='lab-'+process.pid+'-'+key
 p.spec.wiring.ctrl.sda=3
 savePack(p,dir+'/board.json')
 installPack(loadPack(dir))
 try{
   assert.deepEqual(selectPack(id),p)
   assert(listPacks().some(x=>x.id===id&&x.source==='local'))
   assert.throws(()=>installPack(p),/EEXIST/)
 }finally{
   removePack(id)
   fs.unlinkSync(dir+'/board.json')
   fs.rmdirSync(dir)
 }
 assert.throws(()=>selectPack(id),/ENOENT/)
}
// A previous SZP export has no media profile or touch device.
const legacy=selectPack('szp-s3')
delete legacy.board.media
delete legacy.spec.lines
legacy.board.control={cs:['io',0],bl:42,activeLow:true}
legacy.spec.parts.pop()
legacy.steps.length=legacy.board.expect.length=7
validate(legacy)
const point=selectPack('szp-s3')
point.steps[7][2]=320
assert.throws(()=>validate(point),/TOUCH_POINT/)
const bad=selectPack('szp-s3')
bad.board.media.sdmmc.d0=45
assert.throws(()=>validate(bad),/SZP_MEDIA/)
for(const [variant,bit,gpio,low] of [['high',3,10,false],['low',4,11,true]]){
 const p=selectPack('c6-display')
 p.board.id='custom-'+variant+'-'+process.pid
 const panel=p.spec.parts.find(x=>x.id==='panel')
 panel.backlight=true
 p.spec.lines={select:{expander:'io',bit,activeLow:low},backlight:{gpio,activeLow:low},amp:{expander:'io',bit:2,activeLow:false}}
 const add=(step,result)=>{p.steps.push(step);p.board.expect.push(result)}
 add(['line','select'],'INACTIVE')
 add(['gpio',gpio,+!low],'DRIVE')
 add(['line','backlight'],'ACTIVE')
 add(['gpio',gpio,null],'DRIVE')
 add(['line','backlight'],'INACTIVE')
 add(['i2c','ctrl',32,'03'+(249&~(1<<bit)).toString(16),0],'ACK')
 add(['i2c','ctrl',32,'01'+(6|(+!low<<bit)).toString(16).padStart(2,'0'),0],'ACK')
 add(['line','select'],'ACTIVE')
 add(['line','amp'],'ACTIVE')
 add(['disconnect','io',true],'OFF')
 add(['line','select'],'INACTIVE')
 add(['line','amp'],'INACTIVE')
 installPack(p)
 try{
   const loaded=selectPack(p.board.id)
   assert.deepEqual(loaded,p)
   const {bridge}=await import('../models/bridge.mjs')
   const {fabric,controller}=bridge(loaded.spec,{chip:'esp32c6'})
   controller.onSPI(false,[17],0n)
   assert.equal(controller.ignored,1)
   fabric.i2c('ctrl',32,[3,249&~(1<<bit)])
   fabric.i2c('ctrl',32,[1,6|(+!low<<bit)])
   controller.onSPI(false,[17],BigInt(+!low)<<BigInt(gpio))
   assert.deepEqual(controller.panel.commands,[17])
   assert(controller.panel.bl)
   fabric.disconnect('io')
   controller.onSPI(false,[41],0n)
   assert.equal(controller.ignored,2)
 }finally{removePack(p.board.id)}
 for(const [change,code] of [
   [l=>l.select.bit=8,/LINE_SOURCE/],
   [l=>l.amp.bit=bit,/LINE_CONFLICT/],
   [l=>l.backlight.gpio=4,/GPIO_CONFLICT/],
   [l=>l.backlight.gpio=55,/LINE_GPIO/],
   [l=>l.select.expander='eeprom',/LINE_SOURCE/],
   [l=>l.select.activeLow=1,/LINE/]
 ]){
   const q=structuredClone(p)
   change(q.spec.lines)
   assert.throws(()=>validate(q),code)
 }
}
console.log('BOARD PACKS PASS')
