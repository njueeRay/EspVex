import fs from 'node:fs'
import assert from 'node:assert/strict'
import {baselineEngine} from '../sdk/engines.mjs'
import {inspect,assemble} from '../sdk/firmware.mjs'

const [input,...dirs]=process.argv.slice(2)
assert(input&&dirs.length===2,'Expected edge image or build directory and two pkg directories')
const bin=fs.statSync(input).isDirectory()?assemble(input):fs.readFileSync(input)
const {chip,digest,project}=inspect(bin)
assert.equal(project,'edge_probe')
const engines=await Promise.all(dirs.map(baselineEngine))
assert.notEqual(engines[0].version,engines[1].version)
function probe(engine){
 const e=engine.create(chip)
 try{
   e.load_default_rom()
   e.set_boot_from_rom(true)
   e.load_firmware(bin)
   const rows=[]
   let factor,sum=0
   for(const v of [0,1,3,2,0]){
     e.gpio_set_input(4,!!(v&1))
     e.gpio_set_input(5,!!(v&2))
     let log='',match
     const start=performance.now(),deadline=Number(e.emulated_us())+3000000
     do{
       assert(!e.faulted()&&!e.needs_restart(),'GUEST_FAULT')
       assert(performance.now()-start<30000&&Number(e.emulated_us())<deadline,'TIMEOUT')
       log=(log+(e.run_batch(12000)||'')).slice(-8192)
       match=log.match(/EDGE value=(\d+) sum=(\d+)\r?\n/)
     }while(!match)
     factor??=Number(log.match(/EDGE ready factor=(\d+)/)?.[1])
     assert([1,2].includes(factor))
     sum+=v*factor
     const [out,,enable]=e.gpio_state()
     assert(enable&64)
     const row=[+match[1],+match[2],(out>>>6)&1]
     assert.deepEqual(row,[v,sum,sum&1])
     rows.push(row)
   }
   return rows
 }finally{e.free()}
}
const results=engines.map(probe)
assert.deepEqual(...results)
console.log(JSON.stringify({chip,digest,versions:engines.map(e=>e.version),rows:results[0]}))
