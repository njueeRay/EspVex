import {generate,verifyBsp} from '../sdk/bsp.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {selectPack,listPacks,validate,readPack,loadPack,savePack,installPack,removePack} from '../sdk/packs.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'
import {bundle} from '../sdk/projects.mjs'
import {missing,engine,idfVersion} from './doctor.mjs'
import {bridge} from '../models/bridge.mjs'

export async function boards([cmd,op,key,extra,...rest],{arg,absolute,install,help}){
 const session=cmd==='run'&&op==='--board'&&extra==='--session'
 check(session?(rest.length===1||rest.length%2===0&&rest[1]==='--media')&&!!rest[0]:!rest.length,help)
 if(cmd==='board'){
   if(op==='list'&&!key)return console.table(listPacks().map(({digest,...item})=>item))
   check(key,help)
   if(op==='create'){
     const dir=absolute(key),p=selectPack(extra||'c3-mini')
     p.board.id=path.basename(dir)
     if(p.board.media)p.board.bsp=1
     validate(p)
     fs.mkdirSync(dir)
     return savePack(p,path.join(dir,'board.json'))
   }
   if(op==='generate'&&extra){
     const p=/[\\/]|\.json$/i.test(key)?loadPack(absolute(key)):selectPack(key)
     return generate(p,absolute(extra))
   }
   if(op==='export'&&extra)return savePack(selectPack(key),absolute(extra))
   check(!extra,help)
   if(op==='report'){
     const report={schema:1,node:process.version,idf:idfVersion(),runtime:engine(),lastStep:0}
     try{
       const p=/[\\/]|\.json$/i.test(key)?readPack(absolute(key)):selectPack(key)
       report.board=sha(JSON.stringify(p))
       const results=validate(p).results
       Object.assign(report,{chip:p.spec.chip,engine:p.board.engine})
       report.lastStep=results.length
       report.lastOperation=String(p.steps.at(-1)[0])
       if(process.env.ESPVEX_BUILD){
         const {bin,manifest}=bundle(absolute(process.env.ESPVEX_BUILD))
         report.firmware=manifest.digest
         const session=p.board.adapter==='szp'&&![p.board.project,p.board.media?.project].includes(manifest.project)
         report.mode=session?'session':'example'
         check(manifest.chip===p.spec.chip&&(session||[p.board.project,p.board.media?.project].includes(manifest.project)),'PACK_IMAGE')
         report.bsp=verifyBsp(p,bin.subarray(manifest.appOffset,manifest.appEnd))
       }
       report.ok=true
     }catch(e){
       if(e.signals)report.signals=e.signals
       report.ok=false
       if(Number.isInteger(e.completed))report.lastStep=e.completed
       report.error=/^[A-Z][A-Z_0-9]+$/.test(e.message)?e.message:'PACK_LOAD'
       if(e.message.startsWith('PACK_ASSERT '))report.error='PACK_ASSERT'
       process.exitCode=1
     }
     return console.log(JSON.stringify(report))
   }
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
 const media=extra==='--media'
 check(!media||board.media,'PACK_MEDIA_UNAVAILABLE')
 check(cmd==='run'||extra==='--firmware'||media,help)
 check(board.adapter!=='replay','PACK_REPLAY_ONLY')
 check(!session||board.adapter==='szp','SESSION_BOARD')
 const custom=cmd==='run'&&!media&&(session?rest[0]:extra)
 check(!custom||!env.ESPVEX_BUILD,'Unset ESPVEX_BUILD before building a project')
 env.IDF_TARGET=spec.chip
 env.IDF_COMPONENT_MANAGER='0'
 let out=env.ESPVEX_BUILD&&absolute(env.ESPVEX_BUILD)
 if(session&&fs.existsSync(path.join(absolute(custom),'project_description.json')))out=absolute(custom)
 if(!out)check(!missing(spec.chip).length,'Activate ESP-IDF 5.4.2. Missing '+missing(spec.chip).join(', '))
 await install()
 const tilt=board.adapter==='szp'
 if(!out){
   arg('example',custom?absolute(custom):media?'examples/recorder':tilt?'examples/tilt':'example',session?'session':'board')
   out=(await import('./project.mjs')).output
 }
 const {bin,manifest}=bundle(out)
 if(session){
   check(manifest.chip===spec.chip,'PACK_IMAGE')
   if(rest[1]){
     check(board.media,'PACK_MEDIA_UNAVAILABLE')
     const seen=new Set()
     for(let i=2;i<rest.length;i+=2){
       const flag=rest[i],file=rest[i+1]
       check(['--card','--pcm','--save-card'].includes(flag)&&!seen.has(flag)&&file,help)
       seen.add(flag)
       env['ESPVEX_SESSION_'+flag.slice(2).replace('-','_').toUpperCase()]=absolute(file)
     }
     env.ESPVEX_SESSION_MEDIA='1'
   }
   console.log('Session build',out)
   env.ESPVEX_SESSION=out
   env.ESPVEX_EXAMPLE='session'
   return import('../serve.mjs')
 }
 check(manifest.chip===spec.chip&&manifest.project===(media?board.media.project:board.project),'PACK_IMAGE')
 verifyBsp(p,bin.subarray(manifest.appOffset,manifest.appEnd))
 if(media){
   if(cmd==='test'){
     arg(out)
     return import('../tests/media.mjs')
   }
   env.ESPVEX_MEDIA=out
   env.ESPVEX_EXAMPLE='media'
   return import('../serve.mjs')
 }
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
     check(fabric.i2c('ctrl',spec.parts.find(p=>p.id==='eeprom').addr,[3],1).data[0]===90,'EEPROM_READBACK')
   console.log(image.log.slice(-500),'FIRMWARE PASS',key)
 }finally{image.close()}
}
