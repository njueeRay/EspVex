import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {locate,bundle,changeKey} from '../sdk/projects.mjs'
import {sha,read,requireThat as check} from '../sdk/base.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const [action='build',source='example',option]=process.argv.slice(2)
const local=path.join(root,'.local')
fs.mkdirSync(local,{recursive:true})
const lock=path.join(local,'project.lock')
const active=path.join(local,'active.json')
function publish(next){
 const tmp=active+'.'+process.pid
 fs.writeFileSync(tmp,JSON.stringify(next,null,2),{flag:'wx'})
 fs.renameSync(tmp,active)
}
async function preflight(current){
 const cwd=process.cwd()
 process.chdir(root)
 try{
   const {configure}=await import('../workbench.mjs')
   const work=await configure({active:current})
   try{
     const state=await work.boot(current.edge?'edge.direct-'+current.key:'serial.live')
     check(state.digest===current.digest,'BOOT_IDENTITY')
   }finally{work.close()}
 }finally{process.chdir(cwd)}
}
async function activate(build){
 const {bin,manifest,elf,elfHash}=bundle(build)
 const key='fw-'+manifest.digest.slice(0,16)
 const dir=path.join(local,'images')
 fs.mkdirSync(dir,{recursive:true})
 const edge=manifest.chip==='esp32c3'&&manifest.project==='edge_probe'
 const ready=process.env.ESPVEX_READY
 if(!edge)check(ready?.trim()&&ready.length<100,'SET_ESPVEX_READY')
 const current={key,build,elf,elfHash,digest:manifest.digest,project:manifest.project,chip:manifest.chip,ready:edge?undefined:ready,edge}
 const previous=fs.existsSync(active)?read(active):null
 for(const [ext,data] of [['bin',bin],['json',Buffer.from(JSON.stringify(manifest,null,2))]]){
   const f=path.join(dir,key+'.'+ext)
   if(!fs.existsSync(f))fs.writeFileSync(f,data,{flag:'wx'})
   check(sha(fs.readFileSync(f))===sha(data),'CONFLICT')
 }
 if(previous?.current.digest!==manifest.digest||previous?.current.ready!==current.ready||previous.current.build!==build){
   await preflight(current)
   publish({current,previous:previous?.current,revision:Date.now()})
 }
 console.log('IMAGE',key,manifest.chip,manifest.project,manifest.digest,'ELF',elf)
}
function build(project){
 const env=process.env
 check(env.IDF_PATH&&env.IDF_PYTHON_ENV_PATH,'ACTIVATE_IDF')
 const py=path.join(env.IDF_PYTHON_ENV_PATH,process.platform==='win32'?'Scripts/python.exe':'bin/python')
 const sample=project===fs.realpathSync(path.join(root,'example'))
 const chip=env.IDF_TARGET||(sample?'esp32c3':null)
 check(['esp32c3','esp32c6','esp32s3'].includes(chip),'SET_IDF_TARGET')
 const out=path.join(local,'build-'+sha(project+chip).slice(0,12))
 const opts={cwd:project,windowsHide:true,stdio:'inherit',timeout:900000,env:{...env,CMAKE_BUILD_PARALLEL_LEVEL:'2'}}
 const config=['-G','Ninja','-S',project,'-B',out,'-DPYTHON='+py,'-DIDF_TARGET='+chip,'-DSDKCONFIG='+path.join(out,'sdkconfig')]
 if(sample){
   const factor=option||'1'
   check(['1','2'].includes(factor),'FACTOR')
   config.push('-DEDGE_FACTOR='+factor,'-DPROJECT_VER=1.0.'+factor)
 }
 const stamp=path.join(out,'.espvex')
 const key=sha(JSON.stringify([config,env.IDF_PATH]))
 if(!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==key||!fs.existsSync(path.join(out,'build.ninja'))){
   execFileSync('cmake',config,opts)
   fs.writeFileSync(stamp,key)
 }
 execFileSync('ninja',['-C',out,'-j2'],opts)
 return activate(out)
}
try{fs.mkdirSync(lock)}catch(e){if(e.code==='EEXIST')process.exit(75);throw e}
try{
 if(action==='rollback'){
   const {current,previous}=read(active)
   check(previous,'NO_PREVIOUS')
   check(sha(fs.readFileSync(path.join(local,'images',previous.key+'.bin')))===previous.digest,'DIGEST')
   await preflight(previous)
   publish({current:previous,previous:current,revision:Date.now()})
 }else if(action==='import')await activate(fs.realpathSync(source))
 else{
   check(['build','watch'].includes(action),'COMMAND')
   const project=locate(source)
   const limit=Date.now()+3600000
   let last='',rounds=0
   do{
     const key=changeKey(project)
     if(key!==last){
       await sleep(400)
       if(key!==changeKey(project)){check(action==='watch','SOURCE_CHANGED');continue}
       rounds++;last=key
       try{await build(project)}catch(e){if(action!=='watch')throw e;console.error(e.message)}
     }
     if(action==='build')break
     await sleep(1200)
   }while(Date.now()<limit&&rounds<32)
 }
}finally{fs.rmdirSync(lock)}
