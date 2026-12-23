import {Fabric} from './fabric.mjs'
import {chips,requireThat as check} from '../sdk/base.mjs'
export const signals={i2c:['scl','sda'],spi:['clk','mosi','cs','dc'],i2s:['bclk','ws','dout','din']}
export function coverage(spec){
 const warnings=[]
 const selected=new Set()
 for(const {id,type} of spec.buses){
   const map=spec.wiring?.[id]
   if(!map){warnings.push(id+' 未接控制器');continue}
   const missing=signals[type].filter(key=>!Object.hasOwn(map,key))
   if(missing.length)warnings.push(id+' 缺 '+missing.join(', '))
   if(selected.has(type))warnings.push(id+' 重复绑定 '+type)
   selected.add(type)
   if(type==='spi'&&!spec.parts.some(p=>p.bus===id&&p.driver==='dcs565'))warnings.push(id+' 缺显示器')
 }
 if(!selected.has('i2c'))warnings.push('固件桥需要 I²C')
 for(const p of spec.parts)if(['ram-card','pcm-loop'].includes(p.driver))warnings.push(p.id+' 仅事务回放')
 return warnings
}
export function wiring(spec){
 const {chip,wiring={}}=spec
 check(Object.hasOwn(chips,chip),'CHIP')
 const used=new Set()
 for(const [id,pins] of Object.entries(wiring)){
   const bus=spec.buses.find(b=>b.id===id)
   check(bus&&Object.hasOwn(signals,bus.type),'BUS')
   for(const [role,n] of Object.entries(pins)){
     check(signals[bus.type].includes(role)&&Number.isInteger(n)&&n>=0&&n<=chips[chip].max,'SIGNAL')
     check(!used.has(n),'GPIO_CONFLICT')
     used.add(n)
   }
 }
 return spec
}
export function bridge(spec,manifest,library){
 wiring(spec)
 check(spec.chip===manifest.chip,'CHIP_MISMATCH')
 const fabric=new Fabric(spec,library)
 const pins={},selected=new Map()
 for(const [id,map] of Object.entries(spec.wiring||{})){
   const type=fabric.buses.get(id)
   check(!selected.has(type)&&signals[type].every(k=>Object.hasOwn(map,k)),'CONTROLLER_BINDING')
   selected.set(type,id)
   Object.assign(pins,map)
 }
 const spi=selected.get('spi')
 const display=spi&&spec.parts.find(p=>p.bus===spi&&p.driver==='dcs565')
 check(!spi||display,'PANEL_REQUIRED')
 const controller=fabric.controller(selected.get('i2c'),spi,display?.cs)
 return {fabric,controller,b:{chip:spec.chip,parts:[],pins}}
}
