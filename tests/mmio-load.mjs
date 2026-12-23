import assert from 'node:assert/strict'
import {DmaWindow} from '../sdk/mmio.mjs'
import {c6,c6Devices} from '../drivers/c6-devices.mjs'
assert(global.gc,'requires --expose-gc')
const mem=Buffer.alloc(512)
mem.writeUInt32LE(0xc0100100)
mem.writeUInt32LE(c6.sram+64,4)
let index=0,edges=0
const host={dma:new DmaWindow(c6.sram,mem),irq(line,level){
  assert.equal(line,c6.irq)
  assert.equal(level,!(edges++%2))
}}
const {bus,tx}=c6Devices(bytes=>{
  assert.equal(bytes.length,256)
  assert.equal(bytes.readUInt32LE(),index)
  assert.equal(bytes[255],index&255)
})
bus.access(c6.gdma+0x100,9)
bus.access(c6.tx+20,4,host)
function batch(){
  for(let j=0;j<1000;j++){
    mem.writeUInt32LE(++index,64)
    mem[319]=index
    bus.access(c6.gdma+0xe0,0x200000)
    bus.access(c6.tx+8,0x80400,host)
    bus.access(c6.tx+32,4,host)
    bus.access(c6.tx+8,0,host)
  }
}
for(let i=0;i<10;i++)batch()
global.gc()
const rss=process.memoryUsage().rss,times=[]
for(let i=0;i<100;i++){
  const t=performance.now()
  batch()
  times.push(performance.now()-t)
}
global.gc()
const growth=process.memoryUsage().rss-rss
assert.equal(tx.count,110000)
assert.equal(edges,220000)
const rate=1e8/times.reduce((a,b)=>a+b),p95=times.sort((a,b)=>a-b)[94]
console.log(JSON.stringify({transfers:100000,bytes:256,rate,p95,growth}))
assert(growth<64*1024*1024)
if(process.argv.includes('--gate'))assert(rate>=50000&&p95<=35)
