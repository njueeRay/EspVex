import net from 'node:net'
import {guest} from './guest.mjs'
import {attach} from '../sdk/rsp.mjs'
import {requireThat as check} from '../sdk/base.mjs'
const port=Number(process.env.ESPVEX_GDB_PORT||43331)
check(Number.isInteger(port)&&port>1024&&port<65536,'PORT')
const {cpu,inputs,elf}=guest(process.argv[2])
let used=false
const server=net.createServer(socket=>{
 if(used)return socket.destroy()
 used=true
 server.close()
 socket.setNoDelay(true)
 socket.setTimeout(300000,()=>socket.destroy())
 socket.on('error',e=>console.error(e.message))
 socket.on('close',()=>cpu.free())
 attach(socket,cpu,inputs)
})
server.listen(port,'127.0.0.1',()=>console.log('ELF',elf,'\nTarget 127.0.0.1:'+port))
setTimeout(()=>{if(!used){server.close();cpu.free()}},300000).unref()
