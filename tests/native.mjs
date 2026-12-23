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
 const stack=await call('stackTrace')
 console.log('STACK',stack.complete,stack.stackFrames.map(s=>s.name))
 assert.equal(stack.stackFrames[0].line,16)
 assert(stack.complete)
 assert.deepEqual(stack.stackFrames.map(s=>s.name),['app_main','main_task','vPortTaskWrapper'])
 assert.equal((await call('stackTrace',{startFrame:1,levels:1})).stackFrames[0].name,'main_task')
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
