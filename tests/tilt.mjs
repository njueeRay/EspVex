import assert from 'node:assert/strict'
import {Workbench} from '../workbench.mjs'
import {register,circuit} from '../plugins/szp.mjs'
import {sha} from '../sdk/base.mjs'
import fs from 'node:fs'
import {bundle} from '../sdk/projects.mjs'
import {spi3,extendSPI} from '../drivers/s3-spi.mjs'

assert.throws(()=>circuit({sda:2}),/SZP_WIRING/)
const {controller,panel}=circuit()
controller.onSPI(false,[0x11],0n)
assert.equal(panel.commands.length,0)
assert.throws(()=>extendSPI(Buffer.alloc(0)),/ENGINE_MISMATCH/)
const observe=spi3((data,levels)=>controller.onSPI(!!(levels&1n<<39n),data,levels))
const send=()=>{
 observe(0x60025010,1<<27)
 observe(0x60025098,0x11)
 observe(0x60025000,1<<24)
}
observe(0x6002501c,7)
send()
assert.equal(panel.commands.length,0)
controller.i2c(25,[1,4],0)
controller.i2c(25,[3,248],0)
send()
assert.equal(panel.bl,true)
controller.onSPI(true,[],1n<<42n)
assert.equal(panel.bl,false)
assert.deepEqual(panel.commands,[17])
controller.i2c(25,[1,5],0)
send()
assert.deepEqual(panel.commands,[17])
observe(0x6002501c,512)
assert.throws(send,/SPI_FIFO_LENGTH/)
const [build,log]=process.argv.slice(2)
const capture=log?fs.readFileSync(log,'utf8'):''
const rows=[...capture.matchAll(/^TILT FRAME (\d+) (-?\d+) (\d+)\r?$/gm)]
if(log){
 const hashes=[...capture.matchAll(/ELF file SHA256:\s+([a-f0-9]{8,64})/gi)]
 assert.equal(hashes.length,1)
 assert(bundle(build).elfHash.startsWith(hashes[0][1].toLowerCase()),'ELF mismatch')
 assert.equal(capture.match(/^TILT ID 5\r?$/gm)?.length,1)
 assert.equal(capture.match(/^TILT DONE\r?$/gm)?.length,1)
 assert.equal(rows.length,30)
}
const w=new Workbench()
register(w,build,rows.map(m=>+m[2]))
const frame=Buffer.alloc(320*240*2)
const steps=log?rows.map(()=> 'press'):['press','prev','off','next','press']
try{
 let pixels=0
 for(const [i,action] of steps.entries()){
   const s=i?await w.step(action):await w.boot('szp.tilt')
   if(!i)assert.match(s.uart,/TILT ID 5/)
   console.log('TILT',i,s.line,s.frame,s.visible,s.selected,s.spi)
   if(action==='off')assert.equal(s.line,'259')
   else{
     const x=log?+rows[i][2]:{press:0,prev:-6000,next:6000}[action]
     const active=x< -2048?0:x>2048?2:1
     if(log)assert.deepEqual([+rows[i][1],+rows[i][3]],[i,active])
     assert.equal(s.line,x+' '+active)
     for(let t=0;t<3;t++)for(let y=104;y<136;y++)for(let col=0;col<32;col++){
       frame.writeUInt16BE(t===active?[0xf800,0x07e0,0x001f][t]:0x2104,2*(320*y+64+t*80+col))
     }
     pixels+=3072
   }
   assert.equal(s.errors,0)
   assert.equal(s.ignored,1)
   assert.equal(s.pixels,pixels)
   assert.equal(s.frame,sha(frame))
   assert(s.visible&&s.selected)
   assert.equal(Buffer.from(w.snapshot(),'base64').readUInt32BE(20),240)
 }
 console.log('TILT PASS',steps.length)
}finally{w.close()}
