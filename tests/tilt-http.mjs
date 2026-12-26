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
 async function call(op,action){
   const response=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},
     body:JSON.stringify({rev,op,id,action})})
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
 await call('stop')
 console.log('TILT HTTP PASS')
}finally{server.close()}
