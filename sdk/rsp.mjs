import {setImmediate as yieldCPU} from 'node:timers/promises'
import {requireThat as check} from './base.mjs'

export const checksum=s=>[...Buffer.from(s,'latin1')].reduce((a,b)=>(a+b)&255,0).toString(16).padStart(2,'0')
export const packet=s=>'$'+s+'#'+checksum(s)
export function attach(socket,cpu,inputs=[]){
 const points=new Set()
 let buf='',last='',interrupt=false,running=false
 const send=s=>{last=packet(s);socket.write(last)}
 async function resume(single){
   running=true
   interrupt=false
   const deadline=Date.now()+25000
   try{
     do{
       for(let i=0;i<32768;i++){
         cpu.run_batch(1)
         if(single||points.has(cpu.pc()))return 'S05'
         if(cpu.faulted()||cpu.needs_restart())return 'S0b'
       }
       await yieldCPU()
     }while(!interrupt&&!socket.destroyed&&Date.now()<deadline)
     return 'S02'
   }finally{running=false}
 }
 function reply(q){
   if(q.startsWith('qRcmd,')){
     const command=Buffer.from(q.slice(6),'hex').toString()
     const m=/^input (\d+) ([01])$/.exec(command)
     check(m&&inputs.includes(+m[1]),'GPIO')
     cpu.gpio_set_input(+m[1],m[2]==='1')
     return 'OK'
   }
   if(q.startsWith('qSupported'))return 'PacketSize=2000;hwbreak+'
   if(q==='?')return 'S05'
   if(q==='qAttached')return '1'
   if(q==='qC')return 'QC1'
   if(q==='qfThreadInfo')return 'm1'
   if(q==='qsThreadInfo')return 'l'
   if(q==='vCont?')return 'vCont;c;s'
   if(/^H[gc](-1|0|1)$/.test(q)||q==='T1'||q==='!')return 'OK'
   if(q==='g'||/^p[0-9a-f]+$/i.test(q)){
     const b=Buffer.alloc(132)
     const values=[...cpu.registers(),cpu.pc()]
     values.forEach((n,i)=>b.writeUInt32LE(n>>>0,i*4))
     if(q==='g')return b.toString('hex')
     const i=parseInt(q.slice(1),16)
     return i<33?b.subarray(i*4,i*4+4).toString('hex'):''
   }
   const m=q.match(/^m([0-9a-f]+),([0-9a-f]+)$/i)
   if(m){
     const addr=parseInt(m[1],16),len=parseInt(m[2],16)
     check(len<=4096&&addr+len<=2**32,'RANGE')
     return Buffer.from(cpu.read_memory(addr,len)).toString('hex')
   }
   const bp=q.match(/^([Zz])[01],([0-9a-f]+),[0-9a-f]+$/)
   if(bp){
     const address=parseInt(bp[2],16)
     if(bp[1]==='Z'){check(points.size<128,'POINTS');points.add(address)}
     else points.delete(address)
     return 'OK'
   }
   if(/^[cs]$/.test(q)||/^vCont;[cs](:[0-9a-f-]+)?(;c)?$/.test(q))return resume(q==='s'||q.startsWith('vCont;s'))
   if(q==='D'||q==='k'||q.startsWith('D;')){socket.end(packet('OK'));return}
   return ''
 }
 socket.setEncoding('latin1')
 socket.on('data',chunk=>{
   if(chunk.includes('\x03'))interrupt=true
   buf+=chunk.replaceAll('\x03','')
   if(buf.length>32768)return socket.destroy()
   while(buf){
     if(buf[0]!=='$'){
       if(buf[0]==='-')socket.write(last)
       buf=buf.slice(1);continue
     }
     const end=buf.indexOf('#')
     if(end<0||buf.length<end+3)return
     const q=buf.slice(1,end),sum=buf.slice(end+1,end+3)
     buf=buf.slice(end+3)
     if(sum!==checksum(q)){socket.write('-');continue}
     socket.write('+')
     if(running){send('E16');continue}
     try{
       const r=reply(q)
       if(r instanceof Promise)r.then(x=>{if(!socket.destroyed)send(x)}).catch(()=>socket.destroy())
       else if(r!==undefined)send(r)
     }catch{send('E01')}
   }
 })
 socket.on('close',()=>{interrupt=true})
}
