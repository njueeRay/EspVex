import fs from 'node:fs'
import assert from 'node:assert/strict'
import {selectPack} from '../sdk/packs.mjs'
import {bundle} from '../sdk/projects.mjs'
import {open} from '../plugins/media.mjs'
import {seed,files} from '../models/fat.mjs'
import {sha} from '../sdk/base.mjs'

const pack=selectPack(process.env.ESPVEX_PACK||'szp-s3')
const {manifest,bin}=bundle(process.argv[2])
assert.equal(manifest.project,pack.board.media.project)
const rounds=Number(process.argv[3]||10)
assert([1,10].includes(rounds))

function boot(card,x,point,play){
 const {image:s,lines,panel,touch,controller}=open(bin,card,false,undefined,pack,x)
 const output=[],input=[]
 const pcm=s.manifest.pcm,block=pcm.block
 pcm.block=i=>{
   const chunk=Buffer.from(block(i))
   input.push(chunk)
   return chunk
 }
 s.onAudio=data=>{
   assert(lines.active('amp'))
   output.push(Buffer.from(data))
 }
 const wait=key=>{
   s.until(()=>s.log.includes(key)||s.log.includes('MEDIA FAILED')||s.log.includes('abort()'),10000000)
   assert(s.log.includes(key),key)
 }
 try{
   wait('MEDIA DISPLAY')
   assert(s.log.includes('SZP ID 7210 8311 X '+x+'\n')||s.log.includes('SZP ID 7210 8311 X '+x+'\r'))
   assert.equal(controller.ignored,1)
   assert.equal(panel.pixels,76800)
   assert(panel.visible&&!panel.errors&&lines.active('select')&&!lines.active('amp'))
   const expected=Buffer.alloc(153600)
   const active=Math.sign(x)
   for(let y=0;y<240;y++)for(let i=0;i<320;i++){
     const color=(Math.floor(i/10)<<11)|(Math.floor(y/4)<<5)|((i+y)&31)
     const tile=y>=104&&y<136&&i>=144+active*80&&i<176+active*80
     expected.writeUInt16BE(tile?[0xf800,0x07e0,0x001f][active+1]:color,(320*y+i)*2)
   }
   assert.equal(sha(panel.frame),sha(expected))
   if(process.env.ESPVEX_FRAMES==='1'&&!play){
     const file='.local/recorder-'+x+'.rgb565'
     if(!fs.existsSync(file))fs.writeFileSync(file,panel.frame,{flag:'wx'})
   }
   s.advance(110000)
   assert(!s.log.includes('SZP TOUCH')&&!s.log.includes('MEDIA RECORDING'))
   touch.sample(...point)
   wait(play?'MEDIA PLAYED':'MEDIA SAVED')
   assert(s.log.includes('SZP TOUCH '+point.join(' ')))
   assert(!lines.active('amp'))
   const result=Buffer.from(s.e.sd_image()),dir=files(result)
   assert.equal(dir['KEEP    TXT'].toString(),'protected')
   assert(!dir['TAKE    TMP'])
   const wav=dir['TAKE    WAV']
   assert.equal(wav.length,5164)
   assert.equal(wav.readUInt32LE(40),5120)
   assert.equal(wav.readUInt32LE(24),16000)
   const audio=wav.subarray(44)
   assert(Buffer.concat(play?output:input).includes(audio)&&audio.some(v=>v))
   if(play)assert(result.equals(card))
   else assert.equal(output.length,0)
   return {card:result,frame:sha(panel.frame),pcm:sha(audio)}
 }catch(e){console.error(s.log.slice(-1000));throw e}
 finally{s.close()}
}

const hashes=new Set()
for(let i=0;i<rounds;i++){
 const x=[-6000,0,6000][i%3],point=[310-i,20+i]
 const a=boot(seed(),x,point,false)
 const b=boot(a.card,x,[100,120],true)
 assert.equal(a.frame,b.frame)
 assert.equal(a.pcm,b.pcm)
 hashes.add(a.frame)
 console.log('RECORDER ROUND PASS',i+1,x,a.frame,a.pcm)
}
assert.equal(hashes.size,Math.min(3,rounds))
console.log('RECORDER PASS',rounds)
