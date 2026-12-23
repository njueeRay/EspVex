import assert from 'node:assert/strict'
import {coverage} from '../models/bridge.mjs'
assert.deepEqual(coverage({buses:[{id:'aux',type:'i2c'}],parts:[],wiring:{aux:{scl:0}}}),['aux 缺 sda'])
import {standard} from '../models/library.mjs'
for(const [driver,address,expected] of [['es8311',0xfd,[0x83,0x11]],['es7210',0x3d,[0x72,0x10]]]){
 const model=standard().create({driver})
 model.transaction([address,0,0],0)
 assert.deepEqual([...model.transaction([address],2)],expected)
}
import {Panel,PCA9557} from '../models/display.mjs'
import {serialLane,clockedLane,DisplayLink} from '../models/parallel.mjs'
assert.deepEqual(clockedLane(Buffer.from('8d888888888888d8','hex')),Buffer.from([128,1]))
assert.throws(()=>clockedLane(Buffer.alloc(4)),/CLOCK/)
const bytes=Buffer.from(Array.from({length:256},(_,i)=>i))
const packed=Buffer.from([...bytes].flatMap(x=>[6,4,2,0].map(n=>((x>>n)&1)|((x>>(n+1)&1)<<4))))
assert.deepEqual(serialLane(packed),bytes)
assert.throws(()=>serialLane(packed,4,4),/LANE/)
assert.throws(()=>serialLane(packed.slice(1)),/LENGTH/)
const panel=new Panel({width:2,height:1,gap:0})
const io=new PCA9557()
io.transaction([3,0])
const link=new DisplayLink(panel,()=>{
 const pin=n=>!!(io.pins()&(1<<n))
 return {cs:pin(0),dc:pin(1),reset:pin(2),backlight:pin(3)}
})
function send(v,...data){
 io.transaction([1,v])
 return link.send(Uint8Array.from(data))
}
assert(!send(13,17))
assert(!panel.awake)
for(const [cmd,...args] of [[17],[41],[58,85],[54,96],[42,0,0,0,1],[43,0,0,0,0],[44,248,0,7,224]]){
 send(12,cmd)
 if(args.length)send(14,...args)
}
assert(panel.visible&&!panel.errors)
assert.equal(panel.frame.toString('hex'),'f80007e0')
assert(!send(0,41))
assert.equal(panel.frame.toString('hex'),'00000000')
const imu=standard().create({driver:'qmi8658a'})
imu.transaction([2,64])
imu.transaction([8,3])
imu.sample([6400,-1,2,3,4,5,6])
assert.equal(imu.transaction([0x35],2).readInt16LE(),-1)
assert.equal(imu.transaction([0x2e],1)[0],3)
imu.transaction([0x60,0xb0])
assert.equal(imu.transaction([8],1)[0],0)
const nfc=standard().create({driver:'pn532'})
const version=[0,0,255,2,254,212,2,42,0]
assert.equal(nfc.transaction(version,1)[0],1)
assert.deepEqual([...nfc.transaction([],7)],[1,0,0,255,0,255,0])
assert.equal(nfc.transaction([],14)[8],50)
assert.equal(nfc.transaction([...version,1],1)[0],0)
nfc.present([1,2,3,4])
nfc.transaction([0,0,255,4,252,212,74,1,0,225,0],7)
assert.equal(nfc.transaction([],24)[8],1)
import {ParlioTx} from '../models/parlio.mjs'
{
  const ram=Buffer.alloc(128),sent=[]
  const tx=new ParlioTx(data=>sent.push([...data]))
  const start=0x80010
  tx.dma(0x100,9)
  tx.dma(0xe0,0x200000)
  assert.equal(tx.read(16),0x80000000)
  ram.writeUInt32LE(0x80002002,0)
  ram.writeUInt32LE(0x40800020,4)
  ram.writeUInt32LE(0x4080000c,8)
  ram.writeUInt32LE(0xc0002002,12)
  ram.writeUInt32LE(0x40800022,16)
  ram.set([1,2,3,4],32)
  assert.equal(tx.write(8,start,ram),false)
  assert.equal(tx.read(24),4)
  assert.equal(tx.read(16),0)
  assert(tx.write(20,4,ram))
  assert(tx.write(8,start,ram))
  assert.equal(tx.write(32,4,ram),false)
  assert.equal(tx.read(28),0)
  assert.deepEqual(sent,[[1,2,3,4]])
  const bad=(pos,value,reason)=>{
    tx.write(8,0,ram)
    tx.dma(0xe0,0x200000)
    const copy=Buffer.from(ram)
    copy.writeUInt32LE(value,pos)
    assert.throws(()=>tx.write(8,start,copy),reason)
    assert.equal(tx.count,1)
    assert.equal(tx.read(24),0)
  }
  bad(8,0x40800000,/DESCRIPTOR/)
  bad(4,0x4080007f,/BUFFER/)
  bad(0,0x2002,/BUFFER/)
  bad(0,0xc0002002,/LENGTH/)
  bad(12,0x80002002,/EOF/)
}
{
  const raw=Uint8Array.from({length:1024},(_,i)=>(i>>2)^(i*37))
  const expected=Buffer.alloc(256)
  for(let i=0;i<raw.length;i++){
    const pair=((raw[i]>>4)&1)*2+(raw[i]&1)
    expected[i>>2]|=pair<<(6-2*(i%4))
  }
  assert.deepEqual(serialLane(raw),expected)
  const small=new Panel({width:25,height:6,gap:0})
  small.control(true,true)
  for(const [cmd,body] of [[58,[85]],[42,[0,3,0,21]],[43,[0,1,0,4]]]){
    small.spi(false,[cmd]);small.spi(true,body)
  }
  small.spi(false,[44])
  const stream=raw.subarray(0,152)
  for(const chunk of [stream.slice(0,4),stream.slice(4,124),[...stream.slice(124)]])small.spi(true,chunk)
  const frame=Buffer.alloc(300)
  for(let i=0;i<4;i++)frame.set(stream.subarray(i*38,i*38+38),56+i*50)
  assert.deepEqual(small.frame,frame)
  assert.equal(small.pixels,76)
  assert.throws(()=>small.spi(true,[1,2]),/overrun/)
}
console.log('PARALLEL PASS')
