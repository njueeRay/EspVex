import assert from 'node:assert/strict'
import path from 'node:path'
import {Native} from '../tools/native.mjs'
const messages=[]
const session=new Native(m=>messages.push(m))
let seq=0
async function call(command,args={}){
 await session.handleMessage({command,arguments:args,seq:++seq})
 const r=messages.find(m=>m.request_seq===seq)
 assert(r?.success,r?.message||command)
 return r.body
}
try{
 await call('initialize')
 await call('launch',{build:process.argv[2],sourcePrefix:process.argv[3]})
 const source={path:path.resolve('example/main/edge.c')}
 const result=await call('setBreakpoints',{source,breakpoints:[{line:16},{line:9000}]})
 assert.deepEqual(result.breakpoints.map(b=>b.verified),[true,false])
 await call('configurationDone')
 assert.equal(messages.at(-1).body.reason,'breakpoint')
 assert.equal((await call('stackTrace')).stackFrames[0].line,16)
 const pc=async()=>(await call('variables')).variables[0].value
 const first=await pc()
 await call('evaluate',{expression:'input 4 1'})
 await call('continue')
 assert.equal(messages.at(-1).body.reason,'breakpoint')
 assert.equal(await pc(),first)
 await call('stepIn',{granularity:'instruction'})
 assert.notEqual(await pc(),first)
 console.log('DAP PASS',first,await pc())
 await call('disconnect')
}finally{session.dispose()}
