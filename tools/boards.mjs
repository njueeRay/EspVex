import fs from 'node:fs'
import path from 'node:path'
import {selectPack,listPacks,validate,loadPack,savePack,installPack,removePack} from '../sdk/packs.mjs'
import {requireThat as check} from '../sdk/base.mjs'
import {bundle} from '../sdk/projects.mjs'
import {missing} from './doctor.mjs'
import {bridge} from '../models/bridge.mjs'

export async function boards([cmd,op,key,extra,...rest],{arg,absolute,install,help}){
 check(!rest.length,help)
 if(cmd==='board'){
   if(op==='list'&&!key)return console.table(listPacks().map(({digest,...item})=>item))
   check(key,help)
   if(op==='create'){
     const dir=absolute(key),p=selectPack(extra||'c3-mini')
     p.board.id=path.basename(dir)
     validate(p)
     fs.mkdirSync(dir)
     return savePack(p,path.join(dir,'board.json'))
   }
   if(op==='export'&&extra)return savePack(selectPack(key),absolute(extra))
   check(!extra,help)
   if(op==='remove')return removePack(key)
   check(['validate','install'].includes(op),help)
   const p=loadPack(absolute(key))
   if(op==='install')installPack(p)
   return console.log(op,p.board.id,p.spec.chip,validate(p).warnings)
 }
 check(['studio','run','test'].includes(cmd)&&key,help)
 const p=selectPack(key),{board,spec}=p,env=process.env
 env.ESPVEX_PACK=key
 if(cmd==='studio'){
   check(!extra,help)
   env.ESPVEX_EXAMPLE='studio'
   return import('../serve.mjs')
 }
 console.log('REPLAY PASS',key,board.expect,validate(p).warnings)
 if(cmd==='test'&&!extra)return
 check(cmd==='run'||extra==='--firmware',help)
 check(board.adapter!=='replay','PACK_REPLAY_ONLY')
 const custom=cmd==='run'&&extra
 check(!custom||!env.ESPVEX_BUILD,'Unset ESPVEX_BUILD before building a project')
 env.IDF_TARGET=spec.chip
 env.IDF_COMPONENT_MANAGER='0'
 let out=env.ESPVEX_BUILD&&absolute(env.ESPVEX_BUILD)
 if(!out)check(!missing(spec.chip).length,'Activate ESP-IDF 5.4.2. Missing '+missing(spec.chip).join(', '))
 await install()
 const tilt=board.adapter==='szp'
 if(!out){
   arg('example',custom?absolute(extra):tilt?'examples/tilt':'example','board')
   out=(await import('./project.mjs')).output
 }
 const {bin,manifest}=bundle(out)
 check(manifest.chip===spec.chip&&manifest.project===board.project,'PACK_IMAGE')
 if(tilt){
   if(cmd==='test'){
     arg(out)
     return import('../tests/tilt.mjs')
   }
   env.ESPVEX_TILT=out
   env.ESPVEX_EXAMPLE='tilt'
   return import('../serve.mjs')
 }
 const {Image}=await import('../drivers/cosim.mjs')
 const {fabric,controller,b}=bridge(spec,manifest)
 const image=new Image({b,f:{ready:board.ready},bin,controller})
 try{
   image.boot()
   if(board.project==='edge_probe'&&board.ready==='EEPROM read 5a')
     check(fabric.i2c('ctrl',80,[3],1).data[0]===90,'EEPROM_READBACK')
   console.log(image.log.slice(-500),'FIRMWARE PASS',key)
 }finally{image.close()}
}
