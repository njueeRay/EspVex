import assert from 'node:assert/strict'
import {once} from 'node:events'
assert(process.argv[2])
process.env.ESPVEX_TILT=process.argv[2]
process.env.ESPVEX_PORT='42917'
const {server}=await import('../serve.mjs')
const origin='http://127.0.0.1:42917'
try{
 if(!server.listening)await once(server,'listening')
 const catalog=await (await fetch(origin+'/catalog')).json()
 const id='szp.tilt'
 assert(catalog.targets.some(t=>t.id===id))
 let rev=catalog.rev
 async function call(op,action,line){
   const response=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},
     body:JSON.stringify({rev,op,id,action,line})})
   const result=await response.json()
   assert(response.ok,result.error)
   rev=result.rev
   return result
 }
 const a=await call('boot')
 assert(a.visible&&a.png&&a.height===240)
 const b=await call('step','next')
 assert.notEqual(b.png,a.png)
 assert.equal((await call('step','off')).png,b.png)
 assert.equal((await call('step','press')).png,a.png)
 const event=line=>call('event',null,line)
 await assert.rejects(event('EV1 IMU 32768'),/EVENT_FORMAT/)
 await assert.rejects(event('EV1 CARD_REPLACE'),/EVENT_UNSUPPORTED/)
 assert.equal((await event('TILT FRAME 42 2048 2')).png,a.png)
 assert.equal((await event('EV1 IMU 2049')).png,b.png)
 assert.equal((await event('EV1 IMU_LOST')).png,b.png)
 assert.equal((await event('EV1 IMU -2048')).png,a.png)
 const left=await event('EV1 IMU -2049')
 assert.notEqual(left.png,a.png)
 assert.notEqual(left.png,b.png)
 assert.equal((await event('EV1 KEY prev')).png,left.png)
 assert.equal((await event('EV1 KEY press')).png,a.png)
 console.log('SENSOR INPUT PASS')
 await call('stop')
 console.log('TILT HTTP PASS')
}finally{server.close()}
