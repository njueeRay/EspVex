import assert from 'node:assert/strict'
import {once} from 'node:events'
assert(process.argv[2])
process.env.ESPVEX_PORT='42918'
process.argv.splice(2,1,'run','--board','szp-s3','--session',process.argv[2])
await import('../tools/cli.mjs')

const {server}=await import('../serve.mjs')
const origin='http://127.0.0.1:42918'
try{
 if(!server.listening)await once(server,'listening')
 const catalog=await (await fetch(origin+'/catalog')).json()
 const id='szp.session'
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
 const event=line=>call('event',null,line)
 const held=await event('EV2 1 100 KEY down')
 const attached=await call('attach')
 assert.equal(attached.rev,held.rev)
 assert.equal(attached.png,held.png)
 assert.equal(attached.us,held.us)
 assert(held.down&&held.png!==a.png)
 assert.equal((await call('step','tick')).png,held.png)
 assert.equal((await event('EV2 2 110 KEY up')).png,a.png)
 await assert.rejects(call('step','contact'),/TOUCH_POINT/)
 const tap=await event('EV2 3 120 TOUCH 210 30')
 assert.equal(tap.count,4)
 const released=await call('step','release')
 assert.equal(released.count,5)
 await call('stop')
 console.log('SESSION HTTP PASS')
}finally{server.close()}
