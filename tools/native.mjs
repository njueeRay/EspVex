import {guest} from './guest.mjs'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {setImmediate as idle} from 'node:timers/promises'
import {sha,requireThat as check} from '../sdk/base.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const hex=n=>'0x'+(n>>>0).toString(16)
const normalize=s=>process.platform==='win32'?path.resolve(s).toLowerCase():path.resolve(s)

export function lines(text,prefix){
 const addresses=new Map()
 let name,source,line
 for(const row of text.split(/\r?\n/)){
   const head=row.match(/^\s*[\da-f]+ <(.+)>:$/)
   if(head){name=head[1];source=null;continue}
   const loc=row.match(/^(.+):(\d+)(?: \(discriminator \d+\))?$/)
   if(loc){
     source=loc[1]
     if(prefix&&source.startsWith(prefix+'/'))source=path.join(root,source.slice(prefix.length+1))
     line=Number(loc[2]);continue
   }
   const ins=row.match(/^\s*([\da-f]+):\s/)
   if(ins&&source&&line)addresses.set(parseInt(ins[1],16),{name,source,line})
 }
 check(addresses.size,'NO_DWARF')
 return addresses
}

export class Native {
 constructor(send){this.send=send;this.seq=0;this.files=new Map()}
 event(event,body={}){this.send({seq:++this.seq,type:'event',event,body})}
 dispose(){this.closed=true;this.cpu?.free();this.cpu=null}
 launch(a){
   check(!this.cpu&&!this.closed,'SESSION')
   const {cpu,elf,manifest,inputs}=guest(a.build)
   this.cpu=cpu;this.inputs=inputs
   const tool=manifest.chip==='esp32s3'?'xtensa-esp-elf-objdump':'riscv32-esp-elf-objdump'
   const cache=path.join(root,'.local',sha(fs.readFileSync(elf))+'.lines')
   const text=fs.existsSync(cache)?fs.readFileSync(cache,'utf8'):
     execFileSync(tool,['-dl',elf],{windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:64*1024*1024})
   this.map=lines(text,a.sourcePrefix)
 }
 async run(mode){
   this.running=true;this.pause=false
   const cpu=this.cpu,start=this.map.get(cpu.pc()),deadline=Date.now()+90000
   let reason='pause'
   try{
     outer:while(!this.closed&&!this.pause&&Date.now()<deadline){
       for(let i=0;i<8192;i++){
         cpu.run_batch(1)
         const pc=cpu.pc()
         if(this.points?.has(pc)){reason='breakpoint';break outer}
         if(cpu.faulted()||cpu.needs_restart()){reason='exception';break outer}
         if(mode==='instruction'||mode==='line'&&this.map.has(pc)&&this.map.get(pc)?.line!==start?.line){
           reason='step';break outer
         }
       }
       await idle()
     }
   }catch{reason='exception'}finally{this.running=false}
   if(!this.closed)this.event('stopped',{reason,threadId:1,allThreadsStopped:true})
 }
 handleMessage(m){
   const a=m.arguments||{},cmd=m.command
   const reply=(body={},success=true,message)=>this.send({seq:++this.seq,type:'response',request_seq:m.seq,command:cmd,success,body,message})
   try{
     if(cmd==='initialize')return reply({supportsConfigurationDoneRequest:true,supportsSteppingGranularity:true,supportsTerminateRequest:true})
     if(cmd==='launch'){this.launch(a);reply();return this.event('initialized')}
     if(['disconnect','terminate'].includes(cmd)){this.dispose();reply();return this.event('terminated')}
     const cpu=this.cpu
     check(cpu,'NOT_LAUNCHED')
     if(cmd==='threads')return reply({threads:[{id:1,name:'CPU 0'}]})
     if(cmd==='setExceptionBreakpoints')return reply()
     if(cmd==='setBreakpoints'){
       const file=normalize(a.source.path),found=new Map()
       for(const [pc,l] of this.map)if(normalize(l.source)===file&&!found.has(l.line))found.set(l.line,pc)
       const requested=a.breakpoints||[]
       this.files.set(file,requested.map(b=>found.get(b.line)).filter(n=>n!==undefined))
       this.points=new Set([...this.files.values()].flat())
       return reply({breakpoints:requested.map(({line})=>({line,verified:found.has(line)}))})
     }
     if(cmd==='pause'){this.pause=true;return reply()}
     check(!this.running,'RUNNING')
     if(['configurationDone','continue','stepIn','next'].includes(cmd)){
       reply({allThreadsContinued:true})
       this.event('continued',{threadId:1,allThreadsContinued:true})
       return this.run(cmd==='next'||cmd==='stepIn'?a.granularity==='instruction'?'instruction':'line':'continue')
     }
     if(cmd==='stackTrace'){
       const l=this.map.get(cpu.pc())
       return reply({totalFrames:1,stackFrames:[{id:1,name:l?.name||hex(cpu.pc()),line:l?.line||1,column:1,
         instructionPointerReference:hex(cpu.pc()),source:l?{name:path.basename(l.source),path:l.source}:undefined}]})
     }
     if(cmd==='scopes')return reply({scopes:[{name:'CPU',variablesReference:1,expensive:false}]})
     if(cmd==='variables'){
       const names=cpu.is_xtensa()?[...Array.from({length:16},(_,i)=>'a'+i),'PS','SAR','WINDOWBASE','WINDOWSTART','EXCCAUSE','EXCVADDR','EPC1','LBEG','LEND','LCOUNT']:Array.from({length:32},(_,i)=>'x'+i)
       const values=[cpu.pc(),...cpu.registers()]
       return reply({variables:['pc',...names].map((name,i)=>({name,value:hex(values[i]),variablesReference:0}))})
     }
     if(cmd==='evaluate'){
       const gpio=/^input (\d+) ([01])$/.exec(a.expression)
       check(gpio&&this.inputs.includes(+gpio[1]),'Use input 4 1 or input 5 1 with edge_probe')
       cpu.gpio_set_input(+gpio[1],gpio[2]==='1')
       return reply({result:'OK',variablesReference:0})
     }
     reply({},false,'Unsupported '+cmd)
   }catch(e){if(cmd==='launch')this.dispose();reply({},false,e.message)}
 }
}
