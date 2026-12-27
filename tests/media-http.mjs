import fs from 'node:fs'
import assert from 'node:assert/strict'
import {once} from 'node:events'
assert(process.argv[2])
process.env.ESPVEX_MEDIA=process.argv[2]
process.env.ESPVEX_PORT='42918'
const {server}=await import('../serve.mjs')
const origin='http://127.0.0.1:42918'
try{
 if(!server.listening)await once(server,'listening')
 const page=await (await fetch(origin+'/')).text()
 assert(page.includes(fs.readFileSync('VERSION','utf8').trim()+' · esp-emulator'))
 assert(!page.includes('{{VERSION}}'))
 const catalog=await (await fetch(origin+'/catalog')).json()
 const id='media.demo'
 assert(catalog.targets.some(t=>t.id===id))
 let rev=catalog.rev
 async function call(op,action,point,line){
   const response=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},
     body:JSON.stringify({rev,op,id,action,point,line})})
   const result=await response.json()
   assert(response.ok,result.error)
   rev=result.rev
   return result
 }
 const a=await call('boot')
 assert(a.visible&&a.png&&a.height===240)
 assert.equal(a.stage,'ready')
 if(process.env.ESPVEX_PACK)await assert.rejects(call('step','press',[320,0]),/TOUCH_POINT/)
 const saved=await call('step','press',process.env.ESPVEX_PACK?[271,112]:undefined)
 assert.equal(saved.stage,'saved')
 if(process.env.ESPVEX_PACK)assert.match(saved.uart,/SZP TOUCH 271 112/)
 assert.equal((await call('step','next')).stage,'played')
 assert.equal((await call('step','prev')).stage,'ready')
 assert.equal((await call('step','off')).stage,'recovered')
 assert.equal((await call('step','next')).stage,'played')
 if(process.env.ESPVEX_PACK){
   const event=line=>call('event',null,null,line)
   await call('step','prev')
   await assert.rejects(event('EV1 TOUCH 320 0'),/EVENT_FORMAT/)
   assert.match((await event('EV2 7 100 TOUCH 239 319')).uart,/SZP TOUCH 319 0/)
   await call('step','prev')
   assert.match((await event('EV1 TOUCH 319 239')).uart,/SZP TOUCH 319 239/)
   assert.equal((await event('EV1 KEY press')).stage,'played')
   await call('step','prev')
   assert.equal((await event('EV1 CARD_REPLACE')).stage,'recovered')
   console.log('MEDIA INPUT PASS')
 }
 await call('stop')
 console.log('MEDIA HTTP PASS')
}finally{server.close()}
