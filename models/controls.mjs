import {chips,requireThat as check} from '../sdk/base.mjs'

// Logical assertions. An undriven pin never asserts, even for active-low wiring.
export function controls(spec,parts,offline){
 const lines=spec.lines??{}
 check(Object.getPrototypeOf(lines)===Object.prototype,'LINES')
 const used=new Set(Object.values(spec.wiring||{}).flatMap(Object.values))
 for(const p of spec.parts)for(const w of [p.reset,p.backlight])if(Array.isArray(w))used.add(w.join(':'))
 const sources=new Map()
 let levels=0n,enabled=0n,mask=0n
 for(const [name,line] of Object.entries(lines)){
   check(['select','backlight','amp'].includes(name)&&line&&typeof line.activeLow==='boolean','LINE')
   const {gpio,expander,bit,activeLow}=line
   const keys=Object.keys(line).sort().join(',')
   if(keys==='activeLow,gpio'){
     check(Number.isInteger(gpio)&&gpio>=0&&gpio<=chips[spec.chip]?.max,'LINE_GPIO')
     check(!used.has(gpio),'GPIO_CONFLICT')
     used.add(gpio)
     const flag=1n<<BigInt(gpio)
     mask|=flag
     sources.set(name,()=>!!(enabled&flag)&&(!!(levels&flag)!==activeLow))
   }else{
     const src=parts.get(expander)
     check(keys==='activeLow,bit,expander'&&src?.spec.driver==='pca9557'&&Number.isInteger(bit)&&bit>=0&&bit<8,'LINE_SOURCE')
     const key=expander+':'+bit
     check(!used.has(key),'LINE_CONFLICT')
     used.add(key)
     sources.set(name,()=>!offline.has(expander)&&src.model.driving(bit)&&(!!(src.model.pins()&(1<<bit))!==activeLow))
   }
 }
 return {
   mask,
   has:key=>sources.has(key),
   active(key){check(sources.has(key),'LINE_UNKNOWN');return sources.get(key)()},
   sample(value,outputs=mask){levels=value;enabled=outputs},
   drive(pin,value){
     check(Number.isInteger(pin)&&pin>=0&&pin<=48&&[0,1,null].includes(value),'LINE_GPIO')
     const flag=1n<<BigInt(pin)
     check(mask&flag,'LINE_UNKNOWN')
     enabled=value===null?enabled&~flag:enabled|flag
     levels=value?levels|flag:levels&~flag
   }
 }
}
