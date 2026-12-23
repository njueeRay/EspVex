import {Native} from '../tools/native.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
const events=[]
const session=new Native(m=>events.push(m))
const source={path:path.resolve('example/main/circuit.c')}
const lines=fs.readFileSync(source.path,'utf8').split('\n')
const line=s=>1+lines.findIndex(l=>l.includes(s))
let seq=0
async function call(command,args={}){
 await session.handleMessage({command,arguments:args,seq:++seq})
 const response=events.find(m=>m.request_seq===seq)
 assert(response?.success,response?.message)
 return response.body
}
try{
 await call('initialize')
 await call('launch',{build:process.argv[2]})
 assert.equal((await call('threads')).threads.length,2)
 const breakpoints=['printf("EEPROM','CPU1_BREAK'].map(s=>({line:line(s)}))
 const points=await call('setBreakpoints',{source,breakpoints})
 console.log('Resolved',points)
 assert(points.breakpoints.every(b=>b.verified))
 for(const threadId of [1,2]){
   await call(threadId===1?'configurationDone':'continue')
   const event=events.at(-1).body
   console.log('Stop',event)
   assert.equal(event.reason,'breakpoint')
   assert.equal(event.threadId,threadId)
   assert(event.allThreadsStopped)
   const stack=await call('stackTrace',{threadId})
   console.log('CPU',threadId-1,stack.complete,stack.stackFrames.map(f=>f.name))
   assert.equal(stack.stackFrames[0].line,breakpoints[threadId-1].line)
   assert(stack.complete)
   assert.deepEqual(stack.stackFrames.map(f=>f.name),threadId===1?['app_main','main_task','vPortTaskWrapper']:['sample','acquire','worker','vPortTaskWrapper'])
   const pc=stack.stackFrames[0].instructionPointerReference
   assert.equal((await call('variables',{variablesReference:threadId})).variables[0].value,pc)
   await call('stepIn',{threadId,granularity:'instruction'})
   assert.equal(events.at(-1).body.threadId,threadId)
   assert.notEqual((await call('stackTrace',{threadId})).stackFrames[0].instructionPointerReference,pc)
 }
 console.log('DUAL PASS')
}finally{session.dispose()}
