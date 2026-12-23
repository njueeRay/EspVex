import assert from 'node:assert/strict'
import {read,sha} from '../sdk/base.mjs'
import {Fabric} from '../models/fabric.mjs'
assert(global.gc,'run with --expose-gc')
const lab=new Fabric(read('models/mixed.json'))
const panel=lab.parts.get('lcd').model
const spi=(cmd,data)=>{
 lab.spi('display',0,false,[cmd])
 if(data)lab.spi('display',0,true,data)
}
spi(0x11);spi(0x29);spi(0x36,[96]);spi(0x3a,[85])
assert(panel.visible)
const frame=Buffer.alloc(320*240*2),pcm=Buffer.alloc(4096),block=Buffer.alloc(512)
const rss=[],times=[]
let previous=Buffer.alloc(0)
for(let i=0;i<600;i++){
 frame.fill(i&255)
 pcm.writeUInt32LE(i)
 const t=performance.now()
 spi(42,[0,0,1,63]);spi(43,[0,0,0,239]);spi(44,frame)
 assert(panel.frame.equals(frame))
 assert(lab.audio('sound',0,pcm).equals(previous))
 previous=Buffer.from(pcm)
 for(let j=0;j<32;j++){
   const k=i*32+j
   block.writeUInt32LE(k)
   lab.block('display',1,k%4096,block)
   assert(lab.block('display',1,k%4096).equals(block))
 }
 times.push(performance.now()-t)
 if(i%100===99){global.gc();rss.push(process.memoryUsage().rss)}
}
assert.equal(panel.pixels,46080000)
assert.equal(panel.errors,0)
for(let i=0;i<4096;i++)assert.equal(lab.block('display',1,i).readUInt32LE(),19199-(19199-i)%4096)
times.sort((a,b)=>a-b)
const seconds=times.reduce((a,b)=>a+b)/1000
console.log(JSON.stringify({frames:600,pixels:panel.pixels,pcmBytes:pcm.length*600,sectorPairs:19200,
 p50:times[299],p95:times[569],p99:times[593],rss,seconds,framesPerSecond:600/seconds,frameHash:sha(panel.frame)}))
assert(rss.at(-1)-rss[0]<64*1024*1024)
