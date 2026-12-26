import assert from 'node:assert/strict'
import {Image} from '../drivers/cosim.mjs'
import {assemble,inspect} from '../sdk/firmware.mjs'
const bin=assemble(process.argv[2])
const {chip,project}=inspect(bin)
assert.equal(project,'loop_probe')
assert.equal(chip,process.argv[3])
const b={chip,pins:{sda:6,scl:7,bclk:4,ws:5,dout:2,din:3},parts:[
 {id:'adc',driver:'es7210',addr:65},{id:'dac',driver:'es8311',addr:24}
]}
function run(silence){
  const s=new Image({b,bin,f:{}})
  let echoed=0
  try{
   s.onAudio=pcm=>{
     if(!pcm.length)return
     echoed+=pcm.length
     s.send({i2sIn:{pcm:silence?Buffer.alloc(pcm.length):pcm}})
   }
   s.until(()=>/LOOP MATCH \d+\r?\n/.test(s.log)||s.log.includes('abort()'),3000000)
   console.log(s.log.slice(-400),s.formats,echoed)
   assert.match(s.log,/LOOP ID OK/)
   assert.match(s.log,silence?/LOOP MATCH 0\r?\n/:/LOOP MATCH 160\r?\n/)
   assert(echoed>=640&&s.feed)
   console.log('LOOP PASS',chip,silence?'silence':'echo')
  }catch(e){console.error(s.log.slice(-800),s.formats,echoed);throw e}
  finally{s.close()}
}
run(true)
run(false)
