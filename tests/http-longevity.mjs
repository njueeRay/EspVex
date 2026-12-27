// Optional real-time HTTP longevity check. One isolated process per workload.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const [build,mode,seconds='1800']=process.argv.slice(2)
const media=mode==='voice'
assert(build&&(media||mode==='tilt')&&Number.isInteger(+seconds)&&+seconds>=1&&+seconds<=1800)
const port=media?'42965':'42966',origin='http://127.0.0.1:'+port
for(const k of Object.keys(process.env))if(k.startsWith('ESPVEX_SESSION_'))delete process.env[k]
Object.assign(process.env,{ESPVEX_PORT:port,ESPVEX_EXAMPLE:'session',ESPVEX_SESSION:build,ESPVEX_PACK:'szp-s3'})
if(media)process.env.ESPVEX_SESSION_MEDIA='1'
const {server}=await import('../serve.mjs')
let rev=0
async function call(op,action,point,version=rev){
 const response=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},
   body:JSON.stringify({rev:version,op,id:'szp.session',action,point}),signal:AbortSignal.timeout(10000)})
 const state=await response.json()
 if(version!==rev){
   assert.equal(response.status,409)
   assert.equal(state.error,'STALE_TAB')
   return
 }
 assert(response.ok,state.error)
 rev=state.rev
 return state
}
try{
 let s=await call('boot'),checks=0
 const start=performance.now(),times=[],rss=[]
 // Save a real clip and periodically replay it. Other workload alternates tilt.
 for(let i=0;performance.now()-start<seconds*1000;i++){
   const t=performance.now()
   const y=i===0||i===7?203:i%60===16?62:0
   s=media?await call('step',y?'contact':s.point?'release':'tick',y?[160,y]:undefined):
     await call('step',i%2?'prev':'next')
   times.push(performance.now()-t)
   assert(s.visible&&!s.errors&&!s.cycles)
   if(i%30===0){
     const attached=await call('attach')
     for(const key of ['rev','us','frame','png','mediaState','interaction'])assert.deepEqual(attached[key],s[key])
     await call('step','tick',undefined,rev-1)
     rss.push(Math.round(process.memoryUsage.rss()/1048576))
     console.log('sample',i,rss.at(-1),s.us)
     checks++
   }
   await delay(Math.max(0,1000-(performance.now()-t)))
 }
 if(media&&times.length>=60){
   assert(s.mediaState.tx>0)
   assert((await call('step','inspectCard')).entries.some(e=>e.name==='CLIP1   WAV'&&e.size>44))
 }
 times.sort((a,b)=>a-b)
 const p95=times[Math.ceil(times.length*.95)-1]
 console.log(JSON.stringify({mode,seconds:(performance.now()-start)/1000,count:times.length,checks,p95,max:times.at(-1),rss}))
 assert(p95<=(media?800:100))
 await call('stop')
 console.log('SOAK PASS')
}finally{server.close()}
