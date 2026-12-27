import assert from 'node:assert/strict'
import {recipes,runScenario} from '../tools/scenario.mjs'
import {loadPack} from '../sdk/packs.mjs'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
const [build,file]=process.argv.slice(2),pack=loadPack(file)
for(const [name,steps] of Object.entries(recipes)){
 const checkpoints=[]
 const result=await runScenario(build,pack,steps,undefined,(kind,data)=>{
   if(kind==='files')checkpoints.push(data)
 })
 const end=result.results.at(-1)
 assert(end.visible&&!end.errors)
 const tmp='CLIP1   TMP',wav='CLIP1   WAV'
 if(name==='short-touch'){
   assert.equal(end.interaction.clicks,1)
   assert(end.interaction.reads>0&&!checkpoints[0][tmp])
 }else{
   const partial=checkpoints[0][tmp].subarray(44)
   assert(partial.length>0&&partial.every(x=>x===42))
   if(name==='double-power'){
     assert.equal(end.cycles,2)
     assert(checkpoints[1][tmp]&&checkpoints[2][tmp]&&!checkpoints[3][tmp])
     const clip=checkpoints[3][wav]
     assert.equal(clip.readUInt32LE(40),partial.length)
     assert.deepEqual(clip.subarray(44),partial)
   }else{
     assert(!end.media.inserted&&!checkpoints[1][wav])
     assert.deepEqual(checkpoints[1][tmp],checkpoints[0][tmp])
   }
 }
 const json=JSON.stringify(result)
 assert(!/uart|\.img|\.raw|base64|Buffer|\.local/.test(json))
 const expected=JSON.parse(json)
 await runScenario(build,pack,steps,expected)
 expected.identity.card='wrong'
 await assert.rejects(runScenario(build,pack,steps,expected),/SCENARIO_IDENTITY/)
 console.log('SCENARIO PASS',name,end.frame)
}
async function trace(diagnostics){
 const w=new Workbench()
 register(w,build,pack,{diagnostics,media:true})
 try{
   const frames=[]
   await w.boot('szp.session')
   for(const [action,point] of [['contact',[160,203]],['release'],['tick']]){
     const s=await w.step(action,point,100000)
     assert.equal(!!s.interaction,diagnostics)
     frames.push([s.frame,s.us,s.reads,s.mediaState])
   }
   return frames
 }finally{w.close()}
}
assert.deepEqual(await trace(false),await trace(true))
console.log('OBSERVATION PARITY PASS')
