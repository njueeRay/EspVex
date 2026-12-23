import assert from 'node:assert/strict'
import {Fabric} from '../models/fabric.mjs'
import {SectorStore} from '../models/sector-store.mjs'
import {read} from '../sdk/base.mjs'
import {replay} from '../models/transactions.mjs'

const spec={buses:[{id:'spi',type:'spi'}],parts:[0,1].map(cs=>({
  id:'card'+cs,bus:'spi',cs,driver:'ram-card',sectors:4,buffered:true
}))}
const bytes=i=>Buffer.alloc(512,i)
const media=(op,p)=>['media','spi',0,op,p]
const sector=(n,b=null,cs=0)=>['sector','spi',cs,b===null?null:bytes(b).toString('hex'),n]
let cases=0
for(const effect of ['cut','error'])for(const phase of ['before','after'])for(const at of [4,5]){
  const fault=effect==='cut'?'POWER_LOSS':'MEDIA_IO'
  const steps=[sector(0,1),sector(1,2),media('flush'),sector(0,7,1),media('arm',{at,phase,effect})]
  if(at===5)steps.push(sector(0,3))
  steps.push(['expect',fault,at===4?sector(0,3):media('flush')])
  if(effect==='cut')steps.push(['expect','MEDIA_POWERED_OFF',sector(0)])
  else steps.push(sector(0),media('cut'))
  steps.push(media('restart'),sector(0),sector(1),media('restart'),sector(0),sector(0,null,1))
  const run=()=>replay(JSON.parse(JSON.stringify({spec,steps})))
  const result=run()
  assert.deepEqual(result,run())
  const hex=i=>bytes(i).toString('hex')
  const expected=hex(at===5&&phase==='after'?3:1)
  if(effect==='error')assert.equal(result.results.at(-8),hex(at===4&&phase==='before'?1:3))
  assert.deepEqual(result.results.slice(-6),[at+' ON 0 IDLE',expected,hex(2),at+' ON 0 IDLE',expected,hex(7)])
  cases++
}

const direct=new SectorStore({sectors:1})
const original=bytes(8)
direct.block(0,original)
original.fill(9)
direct.restart()
assert.deepEqual(direct.block(0),bytes(8))
assert.throws(()=>direct.arm({at:1,phase:'before',effect:'cut'}),/SEQUENCE/)
assert.throws(()=>direct.arm({at:2,phase:'invalid',effect:'cut'}),/PLAN/)
direct.arm({at:2,phase:'before',effect:'error'})
assert.throws(()=>direct.block(1,original),/SECTOR/)
assert.throws(()=>direct.block(0,[]),/BLOCK_SIZE/)
assert.throws(()=>direct.block(0,original),/MEDIA_IO/)
assert.deepEqual(direct.block(0),bytes(8))
direct.block(0,original)
assert.equal(direct.status.sequence,3)
const large=structuredClone(spec)
large.parts.forEach(x=>x.sectors=8192)
large.parts.push({...large.parts[0],cs:2,id:'extra'})
assert.throws(()=>new Fabric(large),/CAPACITY/)
assert.throws(()=>replay({spec,steps:[['expect','POWER_LOSS',sector(0)]]}),/FAULT_NOT_OBSERVED/)
assert.throws(()=>replay({spec,steps:[['expect','POWER_LOSS',sector(9)]]}),/SECTOR/)
assert.throws(()=>replay({spec,steps:[media('constructor')]}),/MEDIA_ACTION/)
const example=read('models/power-cut.json')
const demo=replay(example).results
assert.equal(demo[5],'EXPECTED POWER_LOSS')
assert.equal(demo[9],'MATCH 1 = 17')
example.steps[4][4].phase='after'
assert.throws(()=>replay(example),/SECTOR_MISMATCH/)
assert.throws(()=>replay({spec,steps:[['fill','spi',0,-1,1]]}),/BYTE/)
console.log('DURABILITY PASS',cases,'replayed pairs')
