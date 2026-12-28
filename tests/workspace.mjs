// Run after importing the public edge_probe project in a clean CI checkout.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {once} from 'node:events'
const {chromium}=createRequire(new URL('../.local/ui/package.json',import.meta.url))('playwright-core')
process.env.ESPVEX_PORT='42959'
// stage-linux uses one second for CLI smoke tests. Chrome startup can exceed it.
process.env.ESPVEX_IDLE_SECONDS='90'
const {server}=await import('../serve.mjs')
let browser
try{
 if(!server.listening)await once(server,'listening')
 browser=await chromium.launch({channel:'chrome',headless:true})
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(10000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const root='http://127.0.0.1:42959/'
 await page.goto(root)
 const ready=()=>page.waitForSelector('#edit:enabled')
 await ready()
 for(const swap of [true,false]){
   const board=swap?'edge.swap':'edge.direct'
   for(const batch of [false,true]){
     if(batch){
       await page.click('[data-tab=tests]')
       await page.click('#results button[title^="'+board+'-"]')
       await ready()
       assert.match(await page.innerText('#busy'),/已通过 [1-9]/)
     }else await page.selectOption('#board',board)
     await ready()
     assert.equal(await page.inputValue('#board'),board)
     await page.click('#edit')
     assert((await page.textContent('#hint')).includes(board))
     const download=page.waitForEvent('download')
     await page.click('#exportBoard')
     const exported=JSON.parse(fs.readFileSync(await (await download).path()))
     assert.deepEqual(exported.pins,{a:swap?5:4,b:swap?4:5,led:6})
     await page.click('#dismiss')
     await page.reload()
     await ready()
     assert.equal(await page.inputValue('#board'),board)
     console.log('WORKSPACE PASS',board,batch?'case':'select')
   }
 }
 await page.click('[data-tab=tests]')
 await page.click('#run')
 await ready()
 const last=await page.inputValue('#board')
 await page.click('#edit')
 assert((await page.textContent('#hint')).includes(last))
 const {targets}=await (await fetch(root+'catalog')).json()
 const pins=targets.find(t=>t.board===last).pins
 for(const [key,pin] of Object.entries(pins))assert.equal(await page.inputValue('#routes [name='+key+']'),String(pin))
 await page.click('#dismiss')
 const {current}=JSON.parse(fs.readFileSync('.local/active.json'))
 await page.click('#upload')
 await page.setInputFiles('#binary','.local/images/'+current.key+'.bin')
 await page.click('#import button[type=submit],#import .primary')
 await page.waitForSelector('#builtin:visible')
 await page.reload()
 await page.waitForSelector('#builtin:visible')
 assert(await page.isDisabled('#restart'))
 assert(await page.isDisabled('#apply'))
 assert.match(await page.innerText('#runMode'),/重新导入/)
 await page.click('#builtin')
 await ready()
 assert.deepEqual(errors,[])
}finally{await browser?.close();server.close()}
