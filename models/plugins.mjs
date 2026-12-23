import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {ecosystem} from './fabric.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'
export const home=fileURLToPath(new URL('../.local/plugins/',import.meta.url))
export const valid=id=>typeof id==='string'&&/^virtual\.[a-z][a-z0-9-]{0,28}$/.test(id)
function decode(raw,digest){
 check(raw.length<=16384&&sha(raw)===digest,'PLUGIN_DIGEST')
 const p=JSON.parse(raw)
 check(Object.keys(p).sort().join(',')==='abi,address,id,readonly,registers,type,version','PLUGIN_FIELDS')
 check(p.abi===1&&valid(p.id)&&p.type==='i2c-registers'&&typeof p.version==='string'&&/^\d+\.\d+\.\d+$/.test(p.version),'PLUGIN_ABI')
 check(Number.isInteger(p.address)&&p.address>=8&&p.address<=119,'PLUGIN_ADDRESS')
 for(const items of [p.registers,p.readonly])check(Array.isArray(items)&&items.length<=256&&items.every(n=>Number.isInteger(n)&&n>=0&&n<=255),'PLUGIN_DATA')
 return p
}
export function install(raw,digest,dir=home){
 const p=decode(raw,digest)
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(path.join(dir,p.id+'.json'),JSON.stringify({digest,raw:raw.toString('base64')}),{flag:'wx'})
 return p.id
}
export function remove(id,dir=home){
 check(valid(id),'PLUGIN_ID')
 fs.unlinkSync(path.join(dir,id+'.json'))
}
export function plugins(dir=home){
 const library=ecosystem(),list=[]
 for(const f of fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort():[]){
   const {digest,raw}=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))
   const p=decode(Buffer.from(raw,'base64'),digest)
   check(f===p.id+'.json','PLUGIN_ID')
   list.push({id:p.id,version:p.version,address:p.address,digest})
   library.register(p.id,()=>{
     const data=new Uint8Array(256)
     data.set(p.registers)
     let pos=0
     return {transaction(w,n){
       if(w.length)pos=w[0]
       for(let i=1;i<w.length;i++){
         if(!p.readonly.includes(pos))data[pos]=w[i]
         pos=(pos+1)%256
       }
       return Uint8Array.from({length:n},()=>data[pos++%256])
     }}
   })
 }
 return {library,list}
}
