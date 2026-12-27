import assert from 'node:assert/strict'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
import {selectPack,validate} from '../sdk/packs.mjs'
const w=new Workbench(),build=process.argv[2]
let writes=0
register(w,build,undefined,{media:true,exportCard(){
 if(++writes===1)throw Object.assign(Error(),{code:'EEXIST'})
}})
try{
 const id='szp.session'
 await w.boot(id)
 await w.step('inspectCard')
 assert.equal(writes,0)
 assert.equal((await w.step('exportCard')).exported.error,'CARD_EXISTS')
 await w.step('tick')
 assert.equal((await w.step('exportCard')).exported.slot,'primary')
 assert.equal(writes,2)
 const s=await w.step('contact',[100,100],100000)
 const end=await w.step('release',undefined,50000)
 assert.ok(end.injectedUs-s.injectedUs>=100000)
 await assert.rejects(w.step('tick',undefined,-1),/EVENT_DURATION/)
}finally{w.close()}
const legacy=selectPack('szp-s3')
delete legacy.board.media
delete legacy.spec.lines
legacy.board.control={cs:['io',0],bl:42,activeLow:true}
legacy.spec.parts.pop()
legacy.steps.length=legacy.board.expect.length=7
validate(legacy)
const old=new Workbench()
register(old,process.argv[3],legacy)
try{
 const s=await old.boot('szp.session')
 assert(!s.actions.includes('contact'))
 await assert.rejects(old.step('contact',[1,1]),/UNSUPPORTED_ACTION/)
 await old.step('tick')
}finally{old.close()}
console.log('SESSION SAFETY PASS')
