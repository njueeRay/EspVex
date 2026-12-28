import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {once} from 'node:events'
const {chromium}=createRequire(new URL('../.local/ui/package.json',import.meta.url))('playwright-core')
process.env.ESPVEX_EXAMPLE='session'
process.env.ESPVEX_PACK='szp-s3'
const voice=process.argv[3]==='voice'
if(voice)process.env.ESPVEX_SESSION_MEDIA='1'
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
 if(!voice)await page.click('#orientation')
 await idle()
 assert.match(await page.innerText('#orientation'),/原生/)
 const lcd=page.locator('#lcd')
 const pos=async(x,y)=>{
   const b=await lcd.boundingBox()
   await page.mouse.move(b.x+b.width*(x+.5)/320,b.y+b.height*(y+.5)/240)
 }
 for(const width of [1366,390]){
   await page.setViewportSize({width,height:width===1366?768:844})
   await lcd.scrollIntoViewIfNeeded()
   await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))))
   if(voice){
     const tap=async y=>{await pos(160,y);await page.mouse.down();await page.mouse.up();await idle()}
     await tap(203)
     assert.match(await page.innerText('#uart'),/view Recording/)
     assert.match(await page.innerText('#interaction'),/状态读取 [1-9]\d* 次 · 应用点击 1/)
     if(width===1366){
       await page.selectOption('#dock','hidden')
       await page.click('#locate');await idle()
       assert.match(await page.innerText('#summary'),/命中 [1-9]/)
       assert.equal(await page.inputValue('#dock'),'bottom')
       assert(await page.evaluate(()=>scrollY===0&&['lcd','interaction','waves'].every(id=>{
         const rect=document.getElementById(id).getBoundingClientRect()
         return rect.top>=0&&rect.top+Math.min(rect.height,id==='waves'?60:rect.height)<=innerHeight&&rect.width>0
       })))
     }
     await tap(203)
     await page.click('[data-a=inspectCard]');await idle()
     assert.match(await page.innerText('#directory'),/CLIP1\.WAV/)
     const before=await page.innerText('#directory')
     await page.reload()
     await idle()
     await page.click('#flat')
     await page.click('[data-a=inspectCard]');await idle()
     assert.equal(await page.innerText('#directory'),before)
     const download=page.waitForEvent('download')
     await page.click('#framePng')
     assert.match((await download).suggestedFilename(),/\.png$/)
     await page.click('[data-a=power]');await idle()
     await lcd.scrollIntoViewIfNeeded()
     await tap(62)
     for(let j=0;j<16&&!/view Played/.test(await page.innerText('#uart'));j++){
       await page.click('[data-a=tick]');await idle()
     }
     assert.match(await page.innerText('#uart'),/view Played/)
     await page.click('[data-a=fullCard]');await idle()
     await page.click('[data-a=primaryCard]');await idle()
     if(width===1366){
       // The second idle up belongs to the stream, not to the gesture.
       const lines=['TOUCH down 177 160','TOUCH up','TOUCH up'].map((s,i)=>'EV3 '+(i+1)+' '+(i*50000)+' '+s)
       await page.setInputFiles('#replay',{name:'touch.txt',mimeType:'text/plain',buffer:Buffer.from(lines.join('\n'))})
       await page.waitForFunction(()=>document.getElementById('sourceState').textContent==='回放结束')
       await idle()
       await page.click('#locate');await idle()
       const ranges=await page.locator('#actionRange option').evaluateAll(opts=>opts.slice(1,5).map(o=>o.value.split('-')))
       const [gesture,extra,release,down]=ranges
       assert.deepEqual(gesture,[down[0],release[1]])
       assert.notEqual(gesture[1],extra[1])
       await page.click('[data-a=primaryCard]');await idle()
     }
     continue
   }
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
