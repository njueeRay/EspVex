import assert from 'node:assert/strict'
import {DmaWindow,MmioBus,replay} from '../sdk/index.mjs'
import {c6,c6Devices} from '../drivers/c6-devices.mjs'
import {bindC6,extendC6} from '../drivers/c6-bus.mjs'
assert.throws(()=>extendC6(Buffer.alloc(0)),/ENGINE_MISMATCH/)

// Independent DMA mailbox. First register copies a word, second acknowledges.
function mailbox(){
  let value=0
  return {abi:1,id:'mailbox',base:256,size:8,irq:5,device:{
    read(){return value},
    write(offset,v,dma){value=offset?0:dma.u32(v);return !offset}
  }}
}
const bus=new MmioBus().map(mailbox())
assert.throws(()=>bus.map({...mailbox(),id:'overlap',base:260}),/CONFLICT/)
assert.throws(()=>bus.map({...mailbox(),id:'conflict',base:512}),/IRQ_CONFLICT/)
assert.throws(()=>bus.map({...mailbox(),base:0xfffffffc}),/RANGE/)
assert.throws(()=>bus.access(257),/ADDRESS/)
assert.throws(()=>bus.access(264),/UNMAPPED/)
const ram=Buffer.alloc(512)
ram.writeUInt32LE(0xfefefefe,0)
const dma=new DmaWindow(0,ram)
assert.throws(()=>dma.copy(511,2),/DMA_RANGE/)
assert.throws(()=>replay(bus,[[256,510]],dma),/DMA_WORD/)
assert.deepEqual(replay(bus,[[256,0],[256,0],[256],[260,0],[256]],dma),
  [['irq',5,true],['read',256,0xfefefefe],['irq',5,false],['read',256,0]])
bus.close()
assert.throws(()=>bus.access(256),/BUS_STATE/)
assert.equal(new MmioBus().map(mailbox()).access(256),0)
let bridge
const run=bindC6({bus:{set(i,f){bridge=f}}})
const first=c6Devices(()=>{}).bus,second=c6Devices(()=>{}).bus
assert.throws(()=>run(first,()=>run(second,()=>{})),/NESTED_C6/)
run(first,()=>bridge(0,0,c6.gdma+0x100,9))
run(first,()=>bridge(0,0,c6.gdma+0xe0,0x200000))
assert.equal(run(first,()=>bridge(1,0,c6.tx+16,0))>>>0,0x80000000)
assert.equal(run(second,()=>bridge(1,0,c6.tx+16,0)),0)
assert.equal(bridge(1,0,c6.tx+16,0),0)
const samples=[]
const {bus:tx}=c6Devices(bytes=>samples.push(bytes))
const addr=c6.tx+8,link=c6.gdma+0xe0
ram.writeUInt32LE(0xc0004004)
ram.writeUInt32LE(c6.sram+128,4)
ram.writeUInt32LE(123,128)
assert.throws(()=>tx.access(link),/WRITE_ONLY/)
const data=new DmaWindow(c6.sram,ram)
assert.deepEqual(replay(tx,[[c6.gdma+0x100,9],[link,0x200000],[c6.tx+20,4],
  [addr,0x80010],[c6.tx+28],[c6.tx+32,4],[c6.tx+28]],data),
  [['irq',63,true],['read',c6.tx+28,4],['irq',63,false],['read',c6.tx+28,0]])
ram.fill(0)
assert.equal(samples[0].readUInt32LE(),123)
console.log('MMIO PASS')
