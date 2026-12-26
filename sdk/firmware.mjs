import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {sha,read,requireThat as check,chips} from './base.mjs'
const MAX=16*1024*1024
export function inspect(bin){
 check(bin.length>=0x10070&&bin.length<=MAX,'FLASH_SIZE')
 const id=bin.readUInt16LE(12)
 const chip=Object.keys(chips).find(k=>chips[k].id===id)
 check(chip,'UNKNOWN_CHIP')
 function image(base,end){
   check(base+24<=bin.length&&bin[base]===233&&bin.readUInt16LE(base+12)===id,'BAD_IMAGE')
   const n=bin[base+1]
   check(n>0&&n<=16&&bin[base+23]===1,'UNSUPPORTED_IMAGE')
   let p=base+24
   for(let i=0;i<n;i++){
     check(p+8<=bin.length,'TRUNCATED')
     p+=8+bin.readUInt32LE(p+4)
     check(p<=end&&p<=bin.length,'SEGMENT_RANGE')
   }
   const tail=Math.ceil((p+1)/16)*16
   check(tail+32<=end&&tail+32<=bin.length,'TRUNCATED')
   check(sha(bin.subarray(base,tail))===bin.toString('hex',tail,tail+32),'IMAGE_DIGEST')
   return tail+32
 }
 image(0,0x8000)
 let app=null,limit=0x9000,p=0x8000
 const slots=new Map()
 let selection
 const parts=[]
 while(p<0x8c00&&bin.readUInt16LE(p)===0x50aa){
   const start=bin.readUInt32LE(p+4),size=bin.readUInt32LE(p+8)
   check(start>=limit&&size>0&&start+size<=MAX,'PARTITION_RANGE')
   const type=bin[p+2],sub=bin[p+3]
   if(type===1&&sub===0){
     check(!selection&&start%4096===0&&size===8192,'OTA_METADATA')
     selection={start,end:start+size}
   }
   if(type===0&&sub>=16&&sub<32){
     check(!slots.has(sub)&&start%65536===0,'OTA_SLOT')
     slots.set(sub,{start,end:start+size})
   }
   if(type===0&&sub===0){
     check(!app,'MULTIPLE_FACTORY')
     app={start,end:start+size}
   }
   limit=start+size;parts.push([start,limit]);p+=32
 }
 check(bin.readUInt16LE(p)===0xebeb&&createHash('md5').update(bin.subarray(0x8000,p)).digest('hex')===bin.toString('hex',p+16,p+32),'PARTITION_CHECKSUM')
 // Never infer the running application from a field dump or an OTA sequence.
 if(selection){
   check(selection.end<=bin.length&&bin.subarray(selection.start,selection.end).every(x=>x===255),'OTA_SELECTION_UNSUPPORTED')
 }
 if(slots.size){
   check(selection&&Array.from(slots.keys()).every((_,i)=>slots.has(16+i)),'OTA_LAYOUT')
   app??=slots.get(16)
 }
 check(app&&app.start%65536===0&&app.end>=app.start+112,'FACTORY_REQUIRED')
 const appEnd=image(app.start,app.end)
 check(bin.readUInt32LE(app.start+32)===0xabcd5432,'NO_DESCRIPTION')
 const project=bin.toString('utf8',app.start+80,app.start+112).split('\0')[0]
 check(/^[a-zA-Z0-9_.-]+$/.test(project),'PROJECT_NAME')
 const version=bin.toString('utf8',app.start+48,app.start+80).split('\0')[0]
 return {project,chip,version,digest:sha(bin),parts,appEnd,appOffset:app.start,bootSlot:app===slots.get(16)?'ota_0':'factory'}
}
export function assemble(dir){
 const base=fs.realpathSync(dir),map=read(inside('flasher_args.json')).flash_files
 function inside(rel){
   check(typeof rel==='string'&&!path.isAbsolute(rel),'BAD_PATH')
   const f=fs.realpathSync(path.resolve(base,rel)),r=path.relative(base,f)
   check(!r.startsWith('..')&&!path.isAbsolute(r)&&fs.statSync(f).isFile(),'BAD_PATH')
   return f
 }
 const segments=Object.entries(map).map(([k,name])=>{
  check(/^(0x[0-9a-f]+|[0-9]+)$/i.test(k),'OFFSET')
  const f=inside(name)
  return {start:Number(k),f,size:fs.statSync(f).size}
 }).sort((a,b)=>a.start-b.start)
 let n=0
 for(const s of segments){
   check(s.start>=n&&s.size>0&&s.start+s.size<=MAX,'FLASH_OVERLAP')
   n=s.start+s.size
 }
 const bin=Buffer.alloc(n,255)
 for(const s of segments){
   const data=fs.readFileSync(s.f)
   check(data.length===s.size,'BUILD_CHANGED')
   data.copy(bin,s.start)
 }
 inspect(bin)
 return bin
}
