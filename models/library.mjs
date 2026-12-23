import {requireThat as check} from '../sdk/base.mjs'
import {PCA9557,Panel} from './display.mjs'
import {PageEEPROM} from './eeprom.mjs'
export class Registers {
 constructor(){this.reg=new Uint8Array(256);this.writes=0;this.ptr=0}
 transaction(w,n){
   if(w.length)this.ptr=w[0]
   if(w.length>1){this.reg.set(w.slice(1),this.ptr);this.writes++}
   return this.reg.slice(this.ptr,this.ptr+n)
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
   .register('page-eeprom',p=>new PageEEPROM(p))
   .register('es7210',()=>new Registers()).register('es8311',()=>new Registers())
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
