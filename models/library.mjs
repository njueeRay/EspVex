import {requireThat as check} from '../sdk/base.mjs'
import {PCA9557,Panel} from './display.mjs'
import {PageEEPROM} from './eeprom.mjs'
import {MotionSensor,ContactlessReader} from './sensors.mjs'
export class Registers {
 constructor(){this.reg=new Uint8Array(256);this.writes=0;this.ptr=0}
 transaction(w,n){
   if(w.length)this.ptr=w[0]
   if(w.length>1){this.reg.set(w.slice(1),this.ptr);this.writes++}
   return this.reg.slice(this.ptr,this.ptr+n)
 }
}
// FT6336 single contact, raw landscape coordinates. Status and P1 at 0x02..06.
export class Touch extends Registers {
 sample(x,y,portrait=false){
   this.reg.fill(0,2,7)
   if(x===null)return
   check(Number.isInteger(x)&&x>=0&&x<(portrait?240:320)&&Number.isInteger(y)&&y>=0&&y<(portrait?320:240),'TOUCH_POINT')
   this.reg.set([1,x>>8,x&255,y>>8,y&255],2)
 }
 transaction(w,n){
   check(w.length<=1,'TOUCH_READ_ONLY')
   const data=super.transaction(w,n)
   if(this.ptr<=2&&data[2-this.ptr]===1)this.onContactRead?.()
   return data
 }
}
export class IdentityRegisters extends Registers {
 constructor(identity){super();this.identity=identity}
 transaction(w,n){
   const data=super.transaction(w,n)
   for(let i=0;i<data.length;i++)data[i]=this.identity[this.ptr+i]??data[i]
   return data
 }
}
export class Library {
 #types=new Map()
 register(id,factory){
   check(typeof factory==='function'&&!this.#types.has(id),'DUPLICATE_MODEL')
   this.#types.set(id,factory)
   return this
 }
 create(spec){
   check(this.#types.has(spec.driver),'UNKNOWN_MODEL')
   return this.#types.get(spec.driver)(spec)
 }
}
export function standard(){
 return new Library().register('pca9557',()=>new PCA9557())
   .register('ft6336',()=>new Touch())
   .register('qmi8658a',()=>new MotionSensor()).register('pn532',()=>new ContactlessReader())
   .register('page-eeprom',p=>new PageEEPROM(p))
   .register('es7210',()=>new IdentityRegisters({0x3d:0x72,0x3e:0x10}))
   .register('es8311',()=>new IdentityRegisters({0xfd:0x83,0xfe:0x11}))
   .register('dcs565',p=>new Panel({...p,gap:p.gap??0}))
   .register('sdspi',p=>({detect:p.detect})).register('absent',()=>null)
}
export class Devices{
 constructor(b,lib=standard()){
   this.byAddr=new Map()
   this.byId=new Map()
   for(const p of b.parts){
     check(!this.byId.has(p.id),'DUPLICATE_DEVICE')
     const model=lib.create(p)
     this.byId.set(p.id,model)
     if(model?.transaction){
       check(Number.isInteger(p.addr)&&p.addr>=8&&p.addr<120&&!this.byAddr.has(p.addr),'ADDRESS')
       this.byAddr.set(p.addr,model)
     }
     if(model instanceof Panel){
       check(!this.panel,'PANEL_LIMIT')
       this.panel=model
     }
   }
   if(this.panel){
     const [id,bit]=this.panel.spec.reset
     this.byId.get(id).level&=~(1<<bit)
     this.sync()
   }
 }
 sync(){
   const pin=([id,bit])=>!!(this.byId.get(id).pins()&(1<<bit))
   if(this.panel)this.panel.control(pin(this.panel.spec.reset),pin(this.panel.spec.backlight))
 }
 i2c(addr,w,n){
   const device=this.byAddr.get(addr)
   if(!device)return {ack:false}
   const data=device.transaction(w,n)
   this.sync()
   return {ack:true,data}
 }
}
