import {Fabric} from './fabric.mjs'
import {chips,requireThat as check} from '../sdk/base.mjs'
export const signals={i2c:['scl','sda'],spi:['clk','mosi','cs','dc'],i2s:['bclk','ws','dout','din']}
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
