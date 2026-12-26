import assert from 'node:assert/strict'
import {DmaWindow} from '../sdk/mmio.mjs'
import {gather,spi3} from '../drivers/s3-spi.mjs'

const base=0x3fc90000,ram=Buffer.alloc(1024)
const win=new DmaWindow(base,ram)
function descriptor(i,flags,addr,next){
 ram.writeUInt32LE(flags>>>0,i)
 ram.writeUInt32LE(addr,i+4)
 ram.writeUInt32LE(next,i+8)
}
const flags=0x80000000|64<<12|64
descriptor(0,flags,base+128,base+12)
descriptor(12,flags|0x40000000,base+192,0)
ram.fill(42,128,256)
const results=[]
const spi=spi3(tx=>results.push(tx))
const write=(addr,v)=>spi(addr,v,()=>win)
const start=()=>write(0x6003f080,0x200000|(base&0xfffff))
const send=()=>write(0x60025000,1<<24)
write(0x6003f0a8,1)
write(0x60025010,1<<27)
write(0x60025030,1<<28)
write(0x6002501c,1023)
for(const [control,addr,next,error] of [
 [flags,base+192,0,/TRUNCATED/],
 [flags,base+192,base,/CHAIN/],
 [flags|0x40000000,base+192,base,/TAIL/],
 [flags|0x40000000,base+1000,0,/RANGE/],
 [64<<12|64,base+192,0,/LENGTH/],
 [0xc0040001,base+192,0,/LENGTH/]
]){
 descriptor(12,control,addr,next)
 assert.throws(start,error)
 assert.throws(send,/DMA_SIZE/)
 assert.equal(results.length,0)
}
descriptor(12,flags|0x40000000,base+192,0)
start()
ram.fill(0)
send()
assert.deepEqual(results,[Buffer.alloc(128,42)])
assert.throws(send,/DMA_SIZE/)
assert.throws(()=>gather(win,base+1),/DMA_WORD/)
console.log('SPI DMA PASS')

// SPI samples both GPIO banks, including write-one-to-set/clear transitions.
const seen=[]
const probe=spi3((_,levels)=>seen.push(levels))
probe(0x60025010,1<<27)
probe(0x6002501c,7)
probe(0x60004010,1<<10)
probe(0x60004004,1<<31)
for(const addr of [0x60004008,0x6000400c]){
 probe(addr,1<<11)
 probe(0x60025000,1<<24)
}
assert.deepEqual(seen,[(1n<<42n)|(1n<<31n)|2048n,(1n<<42n)|(1n<<31n)])
