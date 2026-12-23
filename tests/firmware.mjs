import {configure} from '../workbench.mjs'
import {read} from '../sdk/base.mjs'
import assert from 'node:assert/strict'
const active=read('.local/active.json').current
const work=await configure()
try{
 for(const [board,first] of [['direct',1],['swap',2]]){
   const id='edge.'+board+'-'+active.key
   const states=[await work.boot(id)]
   for(const key of ['a','off','b','off'])states.push(await work.step(key))
   const k=Number(process.argv[2])
   assert([1,2].includes(k))
   assert.equal(states[0].digest,active.digest)
   assert.match(states[0].uart,new RegExp('EDGE ready factor='+k))
   assert.deepEqual(states.map(x=>x.sum),[0,k*first,k*first,k*3,k*3])
   assert(states.every(x=>x.enabled&&x.output===x.sum%2))
   assert(work.trace.read('gpio').events.length>=10)
   assert.equal((await work.boot(id)).sum,0)
   console.log('Firmware PASS',board,k,states.map(x=>x.sum))
 }
}finally{work.close()}
