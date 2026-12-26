import assert from 'node:assert/strict'
import {Image} from '../drivers/cosim.mjs'
import {assemble,inspect} from '../sdk/firmware.mjs'
import {seed,files} from '../models/fat.mjs'

const bin=assemble(process.argv[2])
assert.equal(inspect(bin).project,'slot_probe')
const b={chip:'esp32s3',pins:{clk:14,cmd:15,d0:2},parts:[]}
const original=seed()
function run(media,{ro=false,eject=false,foreign=false}={}){
 const s=new Image({b,f:{media,transport:'sdmmc',ro},bin})
 try{
   s.until(()=>/SLOT (CHECK|NO_MEDIA|FOREIGN)/.test(s.log),10000000)
   console.log(s.log.split('\n').filter(v=>v.includes('SLOT')))
   if(!media){
     assert.match(s.log,/SLOT NO_MEDIA 263/)
     return
   }
   if(eject)s.e.sd_eject()
   s.until(()=>s.log.includes('SLOT END'),10000000)
   console.log(s.log.split('\n').filter(v=>v.includes('SLOT')))
   if(foreign){
     assert.match(s.log,/SLOT FOREIGN/)
     return Buffer.from(s.e.sd_image())
   }
   assert.match(s.log,ro?/SLOT REJECTED/:media===original?/SLOT COMMITTED/:/SLOT RESTORED/)
   assert.match(s.log,eject?/SLOT REMOVED/:/SLOT PRESENT/)
   if(eject)return
   const out=Buffer.from(s.e.sd_image())
   if(ro)assert(out.equals(media),'read-only mutation')
   else{
     const dir=files(out)
     assert.equal(dir['KEEP    TXT'].toString(),'protected')
     assert.equal(dir['PROBE   TXT'].toString(),'EspVex SDMMC')
   }
   return out
 }catch(e){console.error(s.log.slice(-1300));throw e}
 finally{s.close()}
}
const saved=run(original)
run(saved)
run(original,{ro:true})
run(saved,{eject:true})
run(null)
run(saved)
const foreign=seed()
foreign[161*512]=0
assert(run(foreign,{foreign:true}).equals(foreign))
console.log('SDMMC PASS')
