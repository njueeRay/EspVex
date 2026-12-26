import {requireThat as check} from '../sdk/base.mjs'
import {controls} from './controls.mjs'
import {standard} from './library.mjs'
import {SectorStore} from './sector-store.mjs'

const range=(n,max)=>Number.isInteger(n)&&n>=0&&n<max
const name=n=>typeof n==='string'&&/^[a-z][a-z0-9_-]{0,31}$/.test(n)
const key=(bus,port)=>bus+':'+port
export function ecosystem(){
 return standard().register('pcm-loop',()=>{
   let previous=Buffer.alloc(0)
   return {exchange(block){
     check(block.length<=65536&&block.length%4===0,'PCM_STEREO16')
     const out=previous
     previous=Buffer.from(block)
     return out
   }}
 }).register('ram-card',spec=>new SectorStore(spec))
}

// Independent buses. Only model factories in the caller's library may execute.
export class Fabric{
 constructor(spec,library=ecosystem()){
   const {buses,parts}=spec
   check(Array.isArray(buses)&&buses.length<=16&&Array.isArray(parts)&&parts.length<=32,'SIZE')
   this.buses=new Map()
   this.parts=new Map()
   this.routes=new Map()
   this.offline=new Set()
   let bytes=0
   for(const {id,type} of buses){
     check(name(id)&&!this.buses.has(id)&&['i2c','spi','i2s'].includes(type),'BUS')
     this.buses.set(id,type)
   }
   for(const p of parts){
     check(name(p.id)&&!this.parts.has(p.id),'PART')
     const type=this.buses.get(p.bus)
     check(type,'UNKNOWN_BUS')
     const port=type==='i2c'?p.addr:type==='spi'?p.cs:p.slot
     check(type==='i2c'?range(port,120)&&port>=8:range(port,64),'PORT')
     const route=key(p.bus,port)
     check(!this.routes.has(route),'COLLISION')
     if(p.driver==='dcs565'){
       check(range(p.width,1025)&&range(p.height,1025)&&p.width*p.height>0,'DIMENSIONS')
       bytes+=p.width*p.height*2
     }
     if(p.driver==='ram-card')bytes+=(p.sectors??1024)*512*(p.buffered?2:1)
     check(bytes<=16*1024*1024,'CAPACITY')
     const model=library.create(p)
     check(model&&(type==='i2c'?model.transaction:type==='spi'?model.spi||model.block:model.exchange),'INTERFACE')
     this.parts.set(p.id,{spec:p,model})
     this.routes.set(route,p.id)
   }
   this.lines=controls(spec,this.parts,this.offline)
   if(this.lines.has('select')||this.lines.has('backlight')){
     const displays=parts.filter(p=>p.driver==='dcs565')
     check(displays.length===1&&(!this.lines.has('backlight')||displays[0].backlight===true),'LINE_PANEL')
   }
   this.sync()
 }
 sync(){
   const level=wire=>{
     if(typeof wire==='boolean')return wire
     check(Array.isArray(wire)&&wire.length===2&&range(wire[1],8),'WIRE')
     const source=this.parts.get(wire[0])?.model
     check(source?.pins,'PIN_SOURCE')
     return !this.offline.has(wire[0])&&!!(source.pins()&(1<<wire[1]))
   }
   for(const {spec,model} of this.parts.values()){
     if(model.control)model.control(level(spec.reset),this.lines.has('backlight')?this.lines.active('backlight'):level(spec.backlight))
   }
 }
 disconnect(id,off=true){
   check(this.parts.has(id),'PART')
   if(off)this.offline.add(id)
   else this.offline.delete(id)
   this.sync()
 }
 lookup(bus,port,type){
   check(this.buses.get(bus)===type&&range(port,128),'ROUTE')
   const id=this.routes.get(key(bus,port))
   return this.offline.has(id)?undefined:this.parts.get(id)?.model
 }
 i2c(bus,addr,write=[],n=0){
   check(range(n,4097)&&write.length<=4096,'LENGTH')
   const d=this.lookup(bus,addr,'i2c')
   if(!d)return {ack:false}
   const data=d.transaction(write,n)
   this.sync()
   return {ack:true,data}
 }
 spi(bus,cs,dc,tx){
   const d=this.lookup(bus,cs,'spi')
   check(d?.spi,'SPI_OFFLINE')
   if(d.control&&this.lines.has('select')&&!this.lines.active('select'))return
   d.spi(dc,tx)
 }
 audio(bus,slot,pcm){
   const d=this.lookup(bus,slot,'i2s')
   check(d?.exchange,'AUDIO_OFFLINE')
   return d.exchange(pcm)
 }
 block(bus,cs,index,bytes){
   const d=this.lookup(bus,cs,'spi')
   check(d?.block,'MEDIA_OFFLINE')
   return d.block(index,bytes)
 }
 media(bus,cs,op,plan){
   const d=this.lookup(bus,cs,'spi')
   check(d?.block,'MEDIA_OFFLINE')
   check(['arm','flush','cut','restart','status'].includes(op),'MEDIA_ACTION')
   if(op!=='status'){
     check(typeof d[op]==='function','MEDIA_UNSUPPORTED')
     d[op](plan)
   }
   check(d.status,'MEDIA_UNSUPPORTED')
   return d.status
 }
 // Bind one controller segment to the existing Image co-simulation bridge.
 controller(i2c,spi,cs){
   check(this.buses.get(i2c)==='i2c','I2C_BUS')
   const byAddr=new Map(),byId=new Map()
   for(const [id,{model,spec}] of this.parts){
     byId.set(id,model)
     if(spec.bus===i2c)byAddr.set(spec.addr,model)
   }
   const panel=spi===undefined?undefined:this.lookup(spi,cs,'spi')
   check(spi===undefined||panel?.transfer,'PANEL')
   const controller={byAddr,byId,panel,i2c:(addr,w,n)=>this.i2c(i2c,addr,w,n)}
   if(panel&&(this.lines.has('select')||this.lines.has('backlight'))){
     controller.ignored=0
     controller.watchMask=Number(this.lines.mask)
     controller.onSPI=(dc,tx,levels)=>{
       this.lines.sample(levels)
       this.sync()
       if(this.lines.has('select')&&!this.lines.active('select')){controller.ignored++;return}
       this.spi(spi,cs,dc,tx)
     }
   }
   return controller
 }
}
