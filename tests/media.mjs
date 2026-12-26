import assert from 'node:assert/strict'
import {selectPack} from '../sdk/packs.mjs'
import {open} from '../plugins/media.mjs'
import {assemble,inspect} from '../sdk/firmware.mjs'
import {sha} from '../sdk/base.mjs'
import {seed,files} from '../models/fat.mjs'

const bin=assemble(process.argv[2])
const pack=process.env.ESPVEX_PACK?selectPack(process.env.ESPVEX_PACK):null
assert.equal(inspect(bin).project,pack?'szp_recorder':'media_probe')
const expected=Buffer.alloc(320*240*2)
for(let y=0;y<240;y++)for(let x=0;x<320;x++){
 const c=(Math.floor(x/10)<<11)|(Math.floor(y/4)<<5)|((x+y)&31)
 expected.writeUInt16BE(pack&&y>=104&&y<136&&x>=144&&x<176?0x07e0:c,(y*320+x)*2)
}
function wav(image){
 const dir=files(image)
 assert.equal(dir['KEEP    TXT'].toString(),'protected')
 assert(!dir['TAKE    TMP'])
 const data=dir['TAKE    WAV']
 assert(data)
 assert.equal(data.length,5164)
 assert.equal(data.toString('ascii',0,4),'RIFF')
 assert.equal(data.toString('ascii',8,16),'WAVEfmt ')
 assert.equal(data.toString('ascii',36,40),'data')
 for(const [i,v] of [[4,5156],[16,16],[24,16000],[28,64000],[40,5120]])assert.equal(data.readUInt32LE(i),v)
 for(const [i,v] of [[20,1],[22,2],[32,4],[34,16]])assert.equal(data.readUInt16LE(i),v)
 return data.subarray(44)
}
function run(mode,media){
 const {controller,panel,image:s,touch,lines}=open(bin,media,mode==='readonly',undefined,pack)
 const output=[],input=[],sizes=[]
 const onSPI=controller.onSPI
 controller.onSPI=(dc,tx,levels)=>{sizes.push(tx.length);onSPI(dc,tx,levels)}
 const pcm=s.manifest.pcm,block=pcm.block
 pcm.block=i=>{
   const data=Buffer.from(block(i))
   input.push(data)
   return data
 }
 s.onAudio=data=>output.push(Buffer.from(data))
 const wait=mark=>s.until(()=>s.log.includes('MEDIA '+mark)||s.log.includes('abort()'),10000000)
 try{
   wait('DISPLAY')
   assert.equal(sizes.filter(n=>n===7680).length,20)
   assert.equal(controller.ignored,1)
   assert.equal(panel.pixels,76800)
   assert(panel.visible&&!panel.errors)
   assert.equal(sha(panel.frame),sha(expected))
   if(pack){
     assert.match(s.log,/SZP ID 7210 8311 X 0/)
     assert(!lines.active('amp'))
     touch.sample(300,120)
   }
   if(mode==='cut'){
     wait('RECORDING')
     assert.match(s.log,/MEDIA RECORDING/)
     const image=Buffer.from(s.e.sd_image())
     assert.equal(files(image)['TAKE    TMP'].length,684)
     return image
   }
   if(mode==='second-cut'){
     wait('STAGED')
     assert.match(s.log,/MEDIA STAGED/)
     const image=Buffer.from(s.e.sd_image()),dir=files(image)
     assert.equal(dir['REPAIR  NEW'].length,684)
     assert(!dir['REPAIR  WAV'])
     assert(dir['TAKE    TMP'].equals(files(media)['TAKE    TMP']))
     return image
   }
   if(mode==='repair'){
     wait('REPAIRED 640')
     assert.match(s.log,/MEDIA REPAIRED 640/)
     const image=Buffer.from(s.e.sd_image())
     const dir=files(image),src=files(media)['TAKE    TMP']
     assert(dir['TAKE    TMP'].equals(src))
     assert.equal(dir['KEEP    TXT'].toString(),'protected')
     const expected=Buffer.from(src)
     expected.writeUInt32LE(676,4)
     expected.writeUInt32LE(640,40)
     assert(dir['REPAIR  WAV'].equals(expected))
     assert(!dir['REPAIR  NEW'])
     return image
   }
   if(mode==='remove'){
     wait('RECORDING')
     s.e.sd_eject()
     wait('REMOUNT')
     assert.match(s.log,/MEDIA REMOUNT/)
     input.length=0
     s.e.sd_attach(seed(),'')
   }
   const rejected=['readonly','missing','damaged','partial'].includes(mode)
   const end=mode==='play'?'PLAYED':rejected?'FAILED':'SAVED'
   wait(end)
   assert(s.log.includes('MEDIA '+end))
   if(pack){
     assert.match(s.log,/SZP TOUCH 300 120/)
     assert(!lines.active('amp'))
   }
   console.log('MEDIA',mode,end,'SPI',s.spi,'RGB565',panel.pixels)
   if(rejected){
     assert(!s.log.includes('MEDIA SAVED')&&!s.log.includes('MEDIA PLAYED'))
     assert.equal(output.length,0)
   }
   if(media){
     const result=Buffer.from(s.e.sd_image())
     if(rejected)assert(result.equals(media))
     else if(mode==='play'){
       assert(result.equals(media))
       assert(Buffer.concat(output).includes(wav(media)),'PLAYBACK_MISMATCH')
     }else{
       const audio=wav(result)
       assert(Buffer.concat(input).includes(audio)&&audio.some(v=>v),'CAPTURE_MISMATCH')
     }
     return result
   }
 }catch(err){
   console.error(mode,s.log.slice(-1000),sizes.slice(-25),input.length,output.length)
   throw err
 }finally{s.close()}
}
const saved=run('save',seed())
run('play',saved)
const damaged=Buffer.from(saved)
const riff=damaged.indexOf('RIFF',161*512)
assert(riff>0)
damaged[riff]=0
run('damaged',damaged)
const partial=Buffer.from(saved)
const entry=partial.indexOf('TAKE    WAV',129*512)
assert(entry>=129*512&&entry<161*512)
partial.write('TMP',entry+8)
run('partial',partial)
run('readonly',seed())
run('missing',null)
run('play',run('remove',seed()))
const cut=run('cut',seed())
const staged=run('second-cut',cut)
const resumed=run('repair',staged)
assert(run('repair',resumed).equals(resumed))
run('readonly',cut)
run('readonly',staged)
const foreign=Buffer.from(staged)
foreign[161*512]=0
run('partial',foreign)
const short=Buffer.from(cut)
short.writeUInt32LE(683,short.indexOf('TAKE    TMP',129*512)+28)
run('partial',short)
const collision=Buffer.from(staged)
collision[collision.lastIndexOf('RIFF')+45]^=1
run('partial',collision)
console.log('REPAIR RESTART PASS')
const repaired=run('repair',cut)
assert(run('repair',repaired).equals(repaired))
const conflict=Buffer.from(repaired)
conflict[conflict.lastIndexOf('RIFF')+45]^=1
run('partial',conflict)
const bad=Buffer.from(cut)
bad[bad.indexOf('RIFF',161*512)+46]^=1
run('partial',bad)
const full=Buffer.from(cut)
for(const start of [512,65*512])for(let i=2;i<16225;i++){
 if(!full.readUInt16LE(start+2*i))full.writeUInt16LE(65535,start+2*i)
}
run('partial',full)
console.log('REPAIR PASS')
console.log('MEDIA PASS',sha(expected),sha(wav(saved)))

// Deliberately interrupt one boundary at a time. No raw UART, paths or PCM in reports.
function probe(fault,card){
 const {controller,panel,image:s,touch,lines}=open(bin,card,false,undefined,pack)
 const active=lines.active.bind(lines)
 let blocked=0,played=0
 if(fault==='select')lines.active=name=>name==='select'?false:active(name)
 if(fault==='amp')s.audioGate=()=>{if(active('amp'))blocked++;return false}
 s.onAudio=data=>{played+=data.length}
 try{
   const wait=mark=>s.until(()=>s.log.includes('MEDIA '+mark),10000000)
   wait('DISPLAY')
   if(fault==='select'){
     assert(controller.ignored===s.spi&&s.spi>1&&panel.pixels===0)
   }else if(fault==='touch'){
     s.advance(110000)
     assert(panel.visible&&!s.log.includes('SZP TOUCH')&&!s.log.includes('MEDIA RECORDING'))
   }else{
     touch.sample(300,120)
     wait(fault==='amp'?'PLAYED':'FAILED')
     assert(s.log.includes('SZP TOUCH 300 120'))
     if(fault==='amp')assert(blocked>0&&played===0)
     else assert(!s.log.includes('MEDIA SAVED'))
   }
   console.log('BSP PROBE',JSON.stringify({schema:1,board:pack.board.id,fault,us:s.us,
     spi:s.spi,ignored:controller.ignored,pixels:panel.pixels,touched:s.log.includes('SZP TOUCH'),
     blocked,played,last:s.log.match(/MEDIA [A-Z]+/g)?.at(-1)}))
 }finally{s.close()}
}
if(pack){
 probe('select',seed())
 probe('touch',seed())
 probe('amp',saved)
 probe('missing',null)
}
