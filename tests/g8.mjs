import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {board} from '../sdk/index.mjs'
import {wiring} from '../sdk/editor.mjs'
import {attach,packet} from '../sdk/rsp.mjs'
import {read} from '../sdk/base.mjs'
import {changeKey,locate} from '../sdk/projects.mjs'
import {resolve} from 'node:path'
import {Devices} from '../models/library.mjs'
test('page EEPROM wraps writes and advances sequential reads',()=>{
 const d=new Devices({parts:[{id:'storage',driver:'page-eeprom',addr:80}]})
 d.i2c(80,[7,4,5],0)
 assert.deepEqual([...d.i2c(80,[7],2).data],[4,255])
 assert.deepEqual([...d.i2c(80,[255],2).data],[255,5])
 assert.deepEqual([...d.i2c(80,[],1).data],[255])
})
test('editor routes and constraints',()=>{
 const b={...read('boards/direct.json'),id:'user.demo'}
 assert.deepEqual(wiring(b),board(b))
 assert.throws(()=>wiring({...b,pins:{a:4,b:4,led:6}}),/ALIAS/)
 assert.throws(()=>wiring({...b,id:'user.invalid.path'}))
 assert.throws(()=>wiring({...b,pins:{a:8,b:5,led:6}}))
})
test('locate project and compute source identity',()=>{
 assert.equal(locate('.'),resolve('example'))
 assert.equal(changeKey('example').length,64)
 assert.throws(()=>locate('sdk'),/PROJECT/)
})
test('GDB framing, virtual breakpoints and write refusal',async()=>{
 const socket=new EventEmitter(),out=[]
 socket.write=s=>out.push(s);socket.setEncoding=()=>{}
 let pc=0
 const cpu={pc:()=>pc,registers:()=>new Uint32Array(32),run_batch:()=>{pc+=4},faulted:()=>false,needs_restart:()=>false}
 attach(socket,cpu)
 socket.emit('data','$g#00')
 assert.equal(out.at(-1),'-')
 for(const [request,response] of [['Z0,8,4','OK'],['c','S05'],['p20','08000000'],['M0,1:00',''],['m0,1001','E01'],['s','S05'],['p20','0c000000']]){
   const bytes=packet(request)
   socket.emit('data',bytes.slice(0,2))
   socket.emit('data',bytes.slice(2))
   await Promise.resolve()
   assert.equal(out.at(-1),packet(response))
 }
})
