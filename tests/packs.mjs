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
s.board.control.activeLow=false
assert.throws(()=>validate(s),/SZP_WIRING/)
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
console.log('BOARD PACKS PASS')
