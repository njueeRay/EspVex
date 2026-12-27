import assert from 'node:assert/strict'
import fs from 'node:fs'
import {selectPack,validate,savePack} from '../sdk/packs.mjs'
import {header,verifyBsp} from '../sdk/bsp.mjs'
import {variant} from '../web/variant.mjs'
import {bundle} from '../sdk/projects.mjs'

for(const id of ['c3-mini','c6-display','szp-s3']){
 const pack=selectPack(id)
 assert.equal(header(pack),fs.readFileSync('packs/'+id+'/espvex_board.h','utf8').replaceAll('\r',''))
 assert.equal(verifyBsp(pack,Buffer.alloc(0)),'legacy')
}
const reference=selectPack('szp-s3')
const legacy=structuredClone(reference)
delete legacy.board.media
delete legacy.spec.lines
legacy.board.control={cs:['io',0],bl:42,activeLow:true}
legacy.spec.parts.pop()
legacy.steps.length=legacy.board.expect.length=7
validate(legacy)
assert.equal(header(legacy),header(reference))
const lines=structuredClone(reference.spec.lines)
Object.assign(lines.select,{bit:3,activeLow:false})
Object.assign(lines.amp,{bit:4,activeLow:true})
Object.assign(lines.backlight,{gpio:11,activeLow:false})
const media=structuredClone(reference.board.media)
media.i2s.bclk=10
media.sdmmc.d0=9
const lab=variant(reference,'lab-s3',lines,media,{io:25,imu:107,adc:65,codec:24,touch:56})
validate(lab)
assert.deepEqual(lab.board.expect,reference.board.expect)
const bin=Buffer.from(header(lab))
assert.equal(verifyBsp(lab,bin),'matched')
assert.throws(()=>verifyBsp(lab,Buffer.alloc(0)),/BSP_MISSING/)
assert.throws(()=>verifyBsp(lab,Buffer.concat([bin,bin])),/BSP_MARKER/)
for(const [change,signal] of [
 [p=>p.spec.lines.select.bit=5,'SELECT_BIT'],
 [p=>p.spec.lines.backlight.activeLow=true,'BACKLIGHT_LOW'],
 [p=>p.spec.parts.find(p=>p.id==='imu').addr=106,'IMU_ADDR'],
 [p=>p.board.media.i2s.bclk=14,'BCLK']
]){
 const p=structuredClone(lab)
 change(p)
 assert.throws(()=>verifyBsp(p,bin),e=>e.message==='BSP_MISMATCH'&&e.signals.join()===signal)
}
for(const change of [p=>p.board.media.sdmmc.cmd=0,p=>p.board.media.sdmmc.cmd=10,p=>p.spec.lines.amp.bit=2,p=>p.board.media.i2s.din='12',p=>delete p.board.media.i2s.ws]){
 const p=structuredClone(lab)
 change(p)
 assert.throws(()=>validate(p))
}
if(process.argv[2]==='derive'){
 savePack(lab,process.argv[3])
}else if(process.argv[2]){
 const {manifest,bin}=bundle(process.argv[2])
 const app=bin.subarray(manifest.appOffset,manifest.appEnd)
 const custom=process.argv[3]==='check'
 assert.equal(verifyBsp(custom?lab:reference,app),'matched')
 assert.throws(()=>verifyBsp(custom?reference:lab,app),e=>e.message==='BSP_MISMATCH'&&
   ['SELECT_BIT','BACKLIGHT_LOW','IMU_ADDR','BCLK','D0'].every(k=>e.signals.includes(k)))
 if(!custom)savePack(lab,process.argv[3])
 console.log('BSP IMAGE PASS',custom?'lab':'reference')
}
console.log('BSP PASS')
