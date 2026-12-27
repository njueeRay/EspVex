import fs from 'node:fs'
import path from 'node:path'
import {sessionOptions} from '../tools/session-inputs.mjs'
import assert from 'node:assert/strict'
import {Workbench} from '../workbench.mjs'
import {loadPack,selectPack} from '../sdk/packs.mjs'
import {register} from '../plugins/session.mjs'
import {SessionMedia} from '../plugins/session-media.mjs'
import {sha} from '../sdk/base.mjs'

assert.throws(()=>new SessionMedia({pcm:Buffer.alloc(641)}),/PCM_FORMAT/)
assert.throws(()=>new SessionMedia({card:Buffer.alloc(513)}),/CARD_IMAGE/)
const build=process.argv[2],first='CLIP1   WAV',second='CLIP2   WAV',pending='CLIP2   TMP'
const pack=process.argv[3]?loadPack(process.argv[3]):selectPack('szp-s3')
if(process.argv[4])assert.throws(()=>register(new Workbench(),build,loadPack(process.argv[4]),{media:true}),/BSP_MISMATCH/)
function exactPlayback(tx,data){
 const b=Buffer.concat(tx),at=b.indexOf(data)
 assert.ok(at>=0&&at%640===0&&at<=3840&&b.indexOf(data,at+1)===-1,'PCM_SEQUENCE')
 assert.ok(b.subarray(0,at).every(v=>!v)&&b.length-at-data.length<=3840,'DMA_PADDING')
}
const fake=Buffer.alloc(640,23)
assert.throws(()=>exactPlayback([fake,fake],fake),/PCM_SEQUENCE/)
assert.throws(()=>exactPlayback([Buffer.from([1]),fake],fake),/PCM_SEQUENCE/)
const ready='c519b01de1b88a66823c81f3740d7ae7189924b0a187a0411dd3d9128e29cc68'
let baseline,snapshot
async function round(custom){
 const w=new Workbench(),rx=[],tx=[],frames=[]
 let entries,raw
 const pcm=custom?Buffer.alloc(640,42):undefined
 register(w,build,pack,{media:true,card:custom?snapshot:undefined,pcm,observe(kind,data){
   if(kind==='files')entries=data
   if(kind==='card')raw=data
   if(kind==='rx')rx.push(Buffer.from(data))
   if(kind==='tx')tx.push(Buffer.from(data))
 }})
 let s=await w.boot('szp.session')
 const step=async(a='tick',value)=>s=await w.step(a,value)
 const tick=async n=>{while(n--)await step()}
 const tap=async y=>{await step('contact',[160,y]);await step('release');await tick(5)}
 const view=name=>{
   assert.ok(s.uart.match(/view .+/g)?.at(-1)?.startsWith('view '+name+' '),s.uart.slice(-350))
   assert.ok(s.visible&&!s.errors&&!s.diagnostic)
   frames.push(s.frame)
 }
 const inspect=async()=>{
   await step('inspectCard')
   assert.ok(s.entries)
   assert.equal(entries['KEEP    TXT'].toString(),'protected')
 }
 try{
   view('Ready')
   assert.equal(s.bsp,'matched')
   if(!custom)assert.equal(s.frame,ready,'unexpected first frame')
   await tap(203);view('Recording')
   await tap(203);view('Saved')
   await inspect()
   const wav=entries[custom?second:first],data=wav.subarray(44)
   assert.equal(wav.toString('ascii',0,4),'RIFF')
   assert.equal(wav.toString('ascii',8,16),'WAVEfmt ')
   assert.equal(wav.readUInt32LE(4),wav.length-8)
   assert.equal(wav.readUInt32LE(40),data.length)
   assert.equal(wav.readUInt32LE(24),16000)
   assert.ok(data.length>=6400&&data.length%640===0&&Buffer.concat(rx).includes(data))
   if(custom){
     assert.ok(data.every(x=>x===42))
     assert.equal(sha(entries[first]),baseline.wav)
     return
   }
   snapshot=raw
   await tap(62);await tick(14);view('Played')
   exactPlayback(tx,data)
   tx.length=0
   await tap(203);view('Recording')
   assert.equal(s.cycles,0)
   await inspect()
   const partial=entries[pending].subarray(44)
   assert.ok(partial.length>0)
   for(let i=0;i<2;i++){
     await step('power');view('Recovering')
     assert.match(s.uart,/repair synced 2/)
     await inspect()
     assert.ok(entries[pending]&&!entries[second])
   }
   await tick(25);view('Saved')
   await inspect()
   assert.deepEqual(entries[second].subarray(44),partial)
   assert.equal(entries[second].readUInt32LE(40),partial.length)
   assert.ok(!entries[pending])
   await step('readonlyCard')
   await tap(203);await tick(10);view('Card error')
   await inspect()
   assert.deepEqual(entries[first],wav)
   assert.ok(!entries['CLIP3   TMP'])
   await step('primaryCard')
   await step('power');view('Ready')
   await tap(62);await tick(14);view('Played')
   exactPlayback(tx,data)
   await step('fullCard');await tap(203);view('Card full')
   await inspect()
   assert.ok(!entries[first]&&!entries['CLIP1   TMP'])
   await step('primaryCard');await tap(203);view('Recording')
   await step('eject');await tick(20);view('Card error')
   await step('primaryCard');await tick(25)
   await inspect()
   assert.deepEqual(entries[first],wav)
   assert.deepEqual(entries[second].subarray(44),partial)
   const result={frames,wav:sha(wav),bytes:data.length,pcm:sha(data),directory:s.entries}
   baseline??=result
   assert.deepEqual(result,baseline)
   console.log('VOICE PASS',data.length,result.wav,sha(Buffer.from(frames.join(''))))
 }finally{w.close()}
}
for(let i=0;i<10;i++)await round(false)
await round(true)
const file=path.join(build,'snapshot-'+process.pid+'.img')
const env={ESPVEX_SESSION_MEDIA:'1',ESPVEX_SESSION_SAVE_CARD:file}
const opts=sessionOptions(env)
opts.exportCard(snapshot)
try{
 assert.throws(()=>opts.exportCard(Buffer.alloc(512)),/EEXIST/)
 assert.throws(()=>sessionOptions(env),/CARD_EXISTS/)
 assert.deepEqual(sessionOptions({ESPVEX_SESSION_MEDIA:'1',ESPVEX_SESSION_CARD:file}).card,snapshot)
}finally{fs.unlinkSync(file)}
console.log('CUSTOM MEDIA PASS')
