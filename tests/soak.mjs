import {configure} from '../workbench.mjs'
import {read} from '../sdk/base.mjs'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
assert(global.gc,'node --expose-gc tests/soak.mjs')
const {current}=read('.local/active.json')
const w=await configure()
const rows=[],rss=[]
try{
 for(let i=0;i<50;i++){
   const reverse=i%2===1
   const initial=await w.boot('edge.'+(reverse?'swap':'direct')+'-'+current.key)
   const factor=Number(initial.uart.match(/factor=(\d+)/)[1])
   let sum=0
   for(let j=0;j<20;j++){
     const action=['a','off','b','off'][j%4]
     const start=performance.now()
     const state=await w.step(action)
     rows.push(performance.now()-start)
     if(action!=='off')sum+=factor*((action==='a')!==reverse?1:2)
     assert.equal(state.sum,sum)
     assert.equal(state.output,sum%2)
   }
   w.close()
   assert.equal(w.state(),null)
   if((i+1)%10===0){global.gc();rss.push(process.memoryUsage().rss)}
 }
}finally{w.close()}
const times=rows.slice().sort((a,b)=>a-b)
console.log(JSON.stringify({digest:current.digest,sessions:50,steps:rows.length,p95:times[949],p99:times[989],rss,rows}))
assert(rss.at(-1)-rss[0]<64*1024*1024)
