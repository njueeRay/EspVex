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
 function execute(s){
   check(Array.isArray(s),'STEP')
   const [op,bus,port,data,n]=s
   if(op==='gpio'){fabric.lines.drive(bus,port);fabric.sync();return 'DRIVE'}
   if(op==='line')return fabric.lines.active(bus)?'ACTIVE':'INACTIVE'
   if(op==='touch'){
     const d=fabric.parts.get(bus)
     check(d?.spec.driver==='ft6336','TOUCH_DEVICE')
     d.model.sample(port,data)
     return port===null?'UP':'DOWN'
   }
   if(op==='disconnect'){check(typeof port==='boolean','SWITCH');fabric.disconnect(bus,port);return port?'OFF':'ON'}
   if(op==='i2c'){
     const r=fabric.i2c(bus,port,bytes(data),n)
     return r.ack?'ACK '+Buffer.from(r.data).toString('hex'):'NACK'
   }
   if(op==='spi'){fabric.spi(bus,port,!!n,bytes(data));return 'TX'}
   if(op==='i2s')return fabric.audio(bus,port,bytes(data)).toString('hex')
   if(op==='sector')return fabric.block(bus,port,n,data===null?undefined:bytes(data)).toString('hex')
   if(op==='fill'||op==='verify'){
     check(Number.isInteger(data)&&data>=0&&data<=255,'BYTE')
     const block=Buffer.alloc(512,data)
     if(op==='fill')fabric.block(bus,port,n,block)
     else check(block.equals(fabric.block(bus,port,n)),'SECTOR_MISMATCH')
     return (op==='fill'?'WRITE ':'MATCH ')+n+' = '+data
   }
   if(op==='media'){
     const state=fabric.media(bus,port,data,n)
     return [state.sequence,state.powered?'ON':'OFF',state.dirty,state.armed?'ARMED':'IDLE'].join(' ')
   }
   throw Error('STEP')
 }
 const results=steps.map((s,index)=>{
   try{
     if(s?.[0]!=='expect')return execute(s)
     const [,code,step]=s
     check(Array.isArray(s)&&s.length===3&&['MEDIA_IO','POWER_LOSS','MEDIA_POWERED_OFF'].includes(code),'EXPECT')
     try{execute(step)}catch(e){
       if(e.message===code)return 'EXPECTED '+code
       throw e
     }
     throw Error('FAULT_NOT_OBSERVED')
   }catch(error){
     error.completed=index
     throw error
   }
 })
 return {results,warnings:coverage(spec),devices:[...fabric.parts].map(([id,{model}])=>({id,online:!fabric.offline.has(id),pixels:model.pixels,visible:model.visible}))}
}
