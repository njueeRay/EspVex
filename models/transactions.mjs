import {Fabric} from './fabric.mjs'
import {requireThat as check} from '../sdk/base.mjs'
import {wiring,coverage} from './bridge.mjs'
export function replay({spec,steps},library){
 if(spec.chip)wiring(spec)
 const fabric=new Fabric(spec,library)
 check(Array.isArray(steps)&&steps.length<=128,'STEPS')
 const bytes=hex=>{
   check(typeof hex==='string'&&hex.length<=8192&&/^(?:[0-9a-f]{2})*$/i.test(hex),'HEX')
   return Buffer.from(hex,'hex')
 }
 const results=steps.map(s=>{
   check(Array.isArray(s),'STEP')
   const [op,bus,port,data,n]=s
   if(op==='disconnect'){check(typeof port==='boolean','SWITCH');fabric.disconnect(bus,port);return port?'OFF':'ON'}
   if(op==='i2c'){
     const r=fabric.i2c(bus,port,bytes(data),n)
     return r.ack?'ACK '+Buffer.from(r.data).toString('hex'):'NACK'
   }
   if(op==='spi'){fabric.spi(bus,port,!!n,bytes(data));return 'TX'}
   if(op==='i2s')return fabric.audio(bus,port,bytes(data)).toString('hex')
   if(op==='sector')return fabric.block(bus,port,n,data===null?undefined:bytes(data)).toString('hex')
   throw Error('STEP')
 })
 return {results,warnings:coverage(spec),devices:[...fabric.parts].map(([id,{model}])=>({id,online:!fabric.offline.has(id),pixels:model.pixels,visible:model.visible}))}
}
