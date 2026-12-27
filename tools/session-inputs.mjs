import fs from 'node:fs'
import {requireThat as check} from '../sdk/base.mjs'

// Only the local launcher can select paths. Snapshot once on inspection.
export function sessionOptions(env){
 if(env.ESPVEX_SESSION_MEDIA!=='1')return {}
 function input(path,max){
   if(!path)return
   const stat=fs.statSync(path)
   check(stat.isFile()&&stat.size<=max*1024*1024,'MEDIA_INPUT')
   return fs.readFileSync(path)
 }
 let output=env.ESPVEX_SESSION_SAVE_CARD
 check(!output||!fs.existsSync(output),'CARD_EXISTS')
 return {media:true,card:input(env.ESPVEX_SESSION_CARD,32),pcm:input(env.ESPVEX_SESSION_PCM,8),
   observe:output?(kind,data)=>{
     if(kind!=='card'||!output)return
     fs.writeFileSync(output,data,{flag:'wx',mode:0o600})
     output=null
   }:undefined}
}
