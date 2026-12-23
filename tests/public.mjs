import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {Workbench} from '../workbench.mjs'
import {Analyzer,vcd} from '../sdk/analyzer.mjs'
import {board,inspect,Platform,run} from '../sdk/index.mjs'
import {Devices,standard,Registers} from '../models/library.mjs'
import {seed,files,marker} from '../models/fat.mjs'
import {read,sha} from '../sdk/base.mjs'
import {png} from '../models/png.mjs'

// Minimal parser fixture. No executable firmware or ROM.
function fixture(){
 const bin=Buffer.alloc(0x10140)
 for(const base of [0,65536]){
   bin[base]=233;bin[base+1]=1;bin[base+12]=5;bin[base+23]=1
   bin.writeUInt32LE(240,base+28)
   if(base){
     bin.writeUInt32LE(0xabcd5432,base+32)
     bin.write('fixture',base+80)
   }
   const end=base+288
   Buffer.from(sha(bin.subarray(base,end)),'hex').copy(bin,end)
 }
 bin.writeUInt16LE(0x50aa,32768)
 bin.writeUInt32LE(65536,32772)
 bin.writeUInt32LE(65536,32776)
 bin.writeUInt16LE(0xebeb,32800)
 createHash('md5').update(bin.subarray(32768,32800)).digest().copy(bin,32816)
 return bin
}
test('initial OTA image, rejected active selection and damaged images',()=>{
 const b=fixture()
 const seal=()=>createHash('md5').update(b.subarray(0x8000,0x8060)).digest().copy(b,0x8070)
 b.fill(255,0x9000,0xb000)
 for(const [p,type,sub,start,size] of [[0x8000,1,0,0x9000,8192],[0x8020,0,16,65536,65536],[0x8040,0,17,131072,65536]]){
   b.writeUInt16LE(0x50aa,p)
   b[p+2]=type;b[p+3]=sub
   b.writeUInt32LE(start,p+4);b.writeUInt32LE(size,p+8)
 }
 b.writeUInt16LE(0xebeb,0x8060);seal()
 assert.equal(inspect(b).bootSlot,'ota_0')
 assert.equal(inspect(b).appOffset,65536)
 b[0xa000]=0;assert.throws(()=>inspect(b),/OTA_SELECTION/)
 b[0xa000]=255;b[0x8043]=16;seal();assert.throws(()=>inspect(b),/OTA_SLOT/)
 b[0x8043]=18;seal();assert.throws(()=>inspect(b),/OTA_LAYOUT/)
 b[0x8043]=17;seal();b[65590]^=1;assert.throws(()=>inspect(b),/IMAGE_DIGEST/)
})
test('firmware parser and pin validation',()=>{
 const bin=fixture()
 assert.equal(inspect(bin).chip,'esp32c3')
 bin[65590]^=1
 assert.throws(()=>inspect(bin),/IMAGE_DIGEST/)
 const b=read('boards/direct.json')
 assert.throws(()=>board({...b,pins:{a:1,b:1}}),/ALIAS/)
 assert.throws(()=>board({...b,abi:2}),/ABI/)
})
test('workbench opens SDK sessions and rejects invalid switches',async()=>{
 const w=new Workbench(),bin=fixture()
 let closed=0
 const d={abi:1,capabilities:['gpio'],validate(){},create(){return {
   boot:()=>({actions:['tick']}),step:()=>({count:1,actions:[]}),close:()=>closed++}}}
 const b={...read('boards/direct.json'),capabilities:['gpio']}
 w.add({...b,project:'fixture'},bin,()=>d)
 await w.boot(b.id)
 await assert.rejects(w.boot('missing'))
 assert.equal((await w.step('tick')).count,1)
 await assert.rejects(w.step('tick'))
 w.close();w.close();assert.equal(closed,1)
 const p=new Platform().use('gpio',d).add(b)
 await assert.rejects(run(p,[{id:'x',board:b.id,firmware:{bin,...inspect(bin)},steps:[],oracle:()=>false}],()=>{}),/MATRIX_FAILED/)
 assert.equal(p.active,0)
})
test('device factories and address ownership',()=>{
 const lib=standard().register('counter',()=>new Registers())
 const parts=[{id:'port',driver:'pca9557',addr:25},{id:'sensor',driver:'counter',addr:88}]
 const d=new Devices({parts},lib)
 assert.equal(d.i2c(88,[4,42],1).data[0],42)
 assert.equal(d.i2c(99,[],0).ack,false)
 assert.equal(d.i2c(25,[3],1).data[0],255)
 assert.throws(()=>lib.register('counter',()=>null),/DUPLICATE/)
 assert.throws(()=>new Devices({parts:[...parts,{id:'bad',addr:88,driver:'es8311'}]},lib),/ADDRESS/)
 assert.throws(()=>new Devices({parts:[{driver:'invalid'}]}),/UNKNOWN_MODEL/)
})
test('bounded event capture, trigger and power epoch',()=>{
 const a=new Analyzer(3)
 a.record(10,'uart','ready');a.record(12,'gpio','GPIO4',true);a.record(15,'spi','DATA')
 assert.throws(()=>a.record(1,'spi','stale'))
 a.resetClock();a.record(1,'gpio','GPIO4',false)
 assert.equal(a.read().dropped,1)
 assert.equal(a.read('all','DATA').events.length,2)
 assert.equal(a.read('i2c').events.length,0)
 assert.match(vcd(a.read().events),/#12\n1p0\n#17\n0p0/)
})
test('card, PCM and display contracts',()=>{
 assert.equal(Object.keys(files(seed())).length,1)
 assert(marker().block(0).length>0)
 assert.equal(png(Buffer.alloc(110080)).toString('hex',0,4),'89504e47')
 const panel=standard().create({driver:'dcs565',width:1,height:1})
 panel.control(true,true)
 assert.throws(()=>panel.transfer(true,[0],false),/orphan/)
 for(const [op,bytes] of [[0x3a,[85]],[0x36,[96]],[0x2a,[0,0,0,0]],[0x2b,[0,0,0,0]],[0x2c,[1,2]]]){
   panel.transfer(false,[op],true);panel.transfer(true,bytes,false)
 }
 assert.equal(panel.frame.readUInt16BE(),258)
})
