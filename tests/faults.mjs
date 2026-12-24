import assert from 'node:assert/strict'
import {SectorStore} from '../models/sector-store.mjs'
import {compareTx,txTrace} from '../sdk/tx-trace.mjs'
import {c6,c6Devices} from '../drivers/c6-devices.mjs'
import {DmaWindow,replay} from '../sdk/mmio.mjs'
import {extendC6} from '../drivers/c6-bus.mjs'

for(const prefix of [1,255,256,511]){
 const card=new SectorStore({sectors:3,buffered:true})
 card.block(1,Buffer.alloc(512,17))
 card.flush()
 card.block(0,Buffer.alloc(512,33))
 card.block(1,Buffer.alloc(512,34))
 card.arm({at:5,phase:'flush',effect:'tear',sector:1,prefix})
 assert.throws(()=>card.block(2,Buffer.alloc(512)),/TEAR_TARGET/)
 assert.throws(()=>card.flush(),/POWER_LOSS/)
 assert.throws(()=>card.block(1),/POWERED_OFF/)
 for(let i=0;i<2;i++){
   card.restart()
   assert.deepEqual(card.block(1),Buffer.alloc(512,17).fill(34,0,prefix))
   for(const n of [0,2])assert.deepEqual(card.block(n),Buffer.alloc(512,255))
 }
}
for(const prefix of [0,512,1.5])assert.throws(()=>new SectorStore({buffered:true})
 .arm({at:1,phase:'flush',effect:'tear',sector:0,prefix}),/FAULT_PLAN/)

const trace=[1,2,3].map(i=>'TX '+i+' callback '+i).join('\n')+'\nTX complete'
const a={digest:'1'.repeat(64),log:trace}
assert.deepEqual(compareTx(a,a).callbacks,[1,2,3])
assert.throws(()=>compareTx(a,{...a,digest:'2'.repeat(64)}),/IMAGE/)
assert.throws(()=>txTrace(trace.replace('callback 2','callback 1')),/CALLBACK/)
assert.throws(()=>txTrace(trace+'\nTX complete'),/TRAILING/)
assert.throws(()=>txTrace(trace.split('\n')[0]),/INCOMPLETE/)
assert.throws(()=>extendC6(Buffer.alloc(10)),/ENGINE_MISMATCH/)

// Completion before unmask, mask/re-enable while pending, W1C and DMA failure.
const mem=Buffer.alloc(64)
mem.writeUInt32LE(0xc0004004)
mem.writeUInt32LE(c6.sram+24,4)
const dma=new DmaWindow(c6.sram,mem)
const {bus,tx}=c6Devices(()=>{})
const link=c6.gdma+0xe0,en=c6.tx+20,clear=c6.tx+32,start=c6.tx+8
assert.deepEqual(replay(bus,[[c6.gdma+256,9],[link,0x200000],[start,0x80010],
 [en,4],[en,0],[en,4],[clear,1],[clear,4],[clear,4]],dma),
 [true,false,true,false].map(v=>['irq',63,v]))
assert.throws(()=>replay(bus,[[start,0],[link,0x200000],[start,0x80010]],new DmaWindow(c6.sram,Buffer.alloc(12))),/BUFFER/)
assert.equal(tx.count,1)
assert.equal(bus.access(c6.tx+28),0)
console.log('PASS torn sectors, IRQ ordering, failed DMA and trace validation')
