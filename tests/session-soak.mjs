// Run manually with the push_lamp build. No serial port or user data.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {Workbench} from '../workbench.mjs'
import {register} from '../plugins/session.mjs'
import {inputQueue,routeEvent} from '../web/events.mjs'

const w=new Workbench(),q=inputQueue()
register(w,process.argv[2])
try{
 let s=await w.boot('szp.session')
 const start=performance.now(),frames=new Set()
 for(let i=1;i<=7200;i++){
   const due=start+i*250
   await delay(Math.max(0,due-performance.now()))
   assert(performance.now()-start<2100000)
   q.push('EV2 '+i+' '+(250000*i)+' KEY '+(i%2?'down':'up'),performance.now())
   const item=q.pending.shift()
   assert.equal(item.event.seq,i)
   s=await w.step(...routeEvent(item.line,s))
   assert.equal(s.down,Boolean(i%2))
   assert.equal(s.count,i)
   assert.equal(s.pixels,1024*(i+1))
   assert.equal(s.diagnostic,'')
   frames.add(s.frame)
   if(i%240===0)global.gc?.()
   if(i===1||i%240===0)console.log(i,Math.round(performance.now()-start),s.us,process.memoryUsage().heapUsed,process.getActiveResourcesInfo().length)
 }
 assert.equal(frames.size,2)
 assert(!Object.values(q.stats).some(Boolean))
 console.log('SESSION SOAK PASS',s.count,q.stats)
}finally{w.close()}
