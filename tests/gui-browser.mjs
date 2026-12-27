import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {once} from 'node:events'
const {chromium}=createRequire(new URL('../.local/ui/package.json',import.meta.url))('playwright-core')
process.env.ESPVEX_EXAMPLE='session'
process.env.ESPVEX_PACK='szp-s3'
process.env.ESPVEX_SESSION=process.argv[2]
process.env.ESPVEX_PORT='42958'
const {server}=await import('../serve.mjs')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 if(!server.listening)await once(server,'listening')
 const page=await browser.newPage({viewport:{width:1440,height:980}})
 page.setDefaultTimeout(15000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:42958/')
 await page.waitForSelector('#sessionTools')
 const idle=()=>page.waitForSelector('#orientation:enabled',{timeout:8000})
 await page.click('#flat')
 await page.click('#orientation')
 await idle()
 assert.match(await page.innerText('#orientation'),/原生/)
 const lcd=page.locator('#lcd')
 const pos=async(x,y)=>{
   const b=await lcd.boundingBox()
   await page.mouse.move(b.x+b.width*(x+.5)/320,b.y+b.height*(y+.5)/240)
 }
 for(const width of [1440,390]){
   await page.setViewportSize({width,height:980})
   await lcd.scrollIntoViewIfNeeded()
   await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))))
   await pos(160,192);await page.mouse.down();await page.mouse.up();await idle()
   await pos(110,120);await page.mouse.down()
   await pos(155,120);await pos(222,120);await page.mouse.up();await idle()
   await pos(160,192);await page.mouse.down();await page.mouse.up();await idle()
   assert.match(await page.innerText('#uart'),/saved 8[01]/)
   await page.click('[data-a=power]');await idle()
   assert.match(await page.innerText('#uart'),/level 8[01]/)
   assert.match(await page.innerText('#sessionState'),/NVS 已保留/)
 }
 assert.deepEqual(errors,[])
 console.log('GESTURE PASS')
}finally{await browser.close();server.close()}
