import {Image} from './cosim.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'

// Firmware-neutral bring-up with a UART readiness marker and an optional active-low button.
export function serial(meta,{mode,trace,upload}){
 check(mode==='normal'&&typeof meta.ready==='string'&&meta.ready.trim(),'SERIAL_CONFIG')
 return {abi:1,capabilities:['uart'],
   validate(b,info){
     if(info)check(info.project===meta.project,'PROJECT')
   },
   create(b,info,bin){
     let sim
     const wired=Object.hasOwn(b.pins,'button')
     function state(){
       return {id:b.id,mode,custom:!!upload,digest:info.digest,boardSha:sha(JSON.stringify(b)),
        uart:sim.log.slice(-2400),us:sim.us,actions:wired?['idle','down','up']:['idle'],reads:sim.reads,spi:sim.spi,count:0}
     }
     return {
       boot(){
         sim=new Image({b:{...b,parts:[]},f:{ready:meta.ready,pullups:wired?['button']:[]},bin,trace})
         sim.boot()
         return state()
       },
       step(a){
         check(a==='idle'||wired&&['down','up'].includes(a),'ACTION')
         if(a!=='idle')sim.e.gpio_set_input(b.pins.button,a==='up')
         sim.advance(200000)
         return state()
       },
       close(){sim?.close()}
     }
   }
 }
}
