import {generate} from '../sdk/bsp.mjs'
import {selectPack} from '../sdk/packs.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {locate,bundle,changeKey} from '../sdk/projects.mjs'
import {sha,read,requireThat as check} from '../sdk/base.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const [action='build',source='example',option]=process.argv.slice(2)
fs.mkdirSync(path.join(root,'.local'),{recursive:true})
const local=fs.realpathSync(path.join(root,'.local'))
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
 const {bin,manifest,elf:original,elfHash}=bundle(build)
 const elf=path.join(local,'symbols',elfHash+'.elf')
 fs.mkdirSync(path.dirname(elf),{recursive:true})
 if(!fs.existsSync(elf))fs.copyFileSync(original,elf,fs.constants.COPYFILE_EXCL)
 check(sha(fs.readFileSync(elf))===elfHash,'SYMBOLS')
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
 if(previous?.current.digest!==manifest.digest||previous?.current.ready!==current.ready||previous.current.build!==build||previous.current.elf!==elf){
   await preflight(current)
   publish({current,previous:previous?.current,revision:Date.now()})
 }
 console.log('IMAGE',key,manifest.chip,manifest.project,manifest.digest,'ELF',elf)
}
export let output
function build(project){
 const env=process.env
 check(env.IDF_PATH&&env.IDF_PYTHON_ENV_PATH,'ACTIVATE_IDF')
 const py=path.join(env.IDF_PYTHON_ENV_PATH,process.platform==='win32'?'Scripts/python.exe':'bin/python')
 const sample=project===fs.realpathSync(path.join(root,'example'))
 const existing=path.join(project,'sdkconfig')
 const configured=fs.existsSync(existing)?fs.readFileSync(existing,'utf8').match(/^CONFIG_IDF_TARGET="([^"]+)"/m)?.[1]:null
 const chip=env.IDF_TARGET||configured||(sample?'esp32c3':null)
 check(['esp32c3','esp32c6','esp32s3'].includes(chip),'SET_IDF_TARGET')
 const out=path.join(local,'build-'+sha(JSON.stringify([project,chip,env.IDF_PATH,py])).slice(0,12))
 if(!sample&&configured){
   check(configured===chip,'CONFIG_TARGET')
   fs.mkdirSync(out,{recursive:true})
   const sourceHash=sha(fs.readFileSync(existing))
   const lastConfig=path.join(out,'.source-config')
   if(!fs.existsSync(lastConfig)||fs.readFileSync(lastConfig,'utf8')!==sourceHash||!fs.existsSync(path.join(out,'sdkconfig'))){
     fs.copyFileSync(existing,path.join(out,'sdkconfig'))
     fs.writeFileSync(lastConfig,sourceHash)
   }
 }
 const opts={cwd:project,windowsHide:true,stdio:'inherit',timeout:900000,env:{...env,CMAKE_BUILD_PARALLEL_LEVEL:'2'}}
 const config=['-G','Ninja','-S',project,'-B',out,'-DPYTHON='+py,'-DIDF_TARGET='+chip,'-DSDKCONFIG='+path.join(out,'sdkconfig')]
 if(sample){
   const circuit=action==='example'&&option==='board'
   config.push('-DESPVEX_CIRCUIT='+(circuit?'ON':'OFF'))
   const factor=circuit?'1':option||'1'
   check(['1','2'].includes(factor),'FACTOR')
   config.push('-DEDGE_FACTOR='+factor,'-DPROJECT_VER=1.0.'+factor)
 }
 if(action==='example'&&!sample&&option!=='session')config.push('-DPROJECT_VER=1')
 if(action==='example'&&['board','session'].includes(option)&&env.ESPVEX_PACK){
   const pack=selectPack(env.ESPVEX_PACK)
   if(pack.board.adapter==='szp'||pack.board.project==='edge_probe'){
     const dir=path.join(out,'espvex-bsp')
     generate(pack,dir,true)
     config.push('-DESPVEX_BSP_DIR='+dir.replaceAll('\\','/'))
   }
 }else config.push('-DESPVEX_BSP_DIR=')
 const stamp=path.join(out,'.espvex')
 const key=sha(JSON.stringify([config,env.IDF_PATH]))
 if(!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==key||!fs.existsSync(path.join(out,'build.ninja'))){
   execFileSync('cmake',config,opts)
   fs.writeFileSync(stamp,key)
 }
 execFileSync('ninja',['-C',out,'-j2'],opts)
 if(action==='example'){output=out;return}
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
   check(['build','watch','example'].includes(action),'COMMAND')
   const project=locate(source)
   const limit=Date.now()+3600000
   let last='',rounds=0,stop=false
   const max=Number(process.env.ESPVEX_ROUNDS||32)
   check(Number.isInteger(max)&&max>=1&&max<=32,'ROUNDS')
   process.once('SIGINT',()=>{stop=true})
   do{
     const key=changeKey(project)
     if(key!==last){
       await sleep(400)
       if(key!==changeKey(project)){check(action==='watch','SOURCE_CHANGED');continue}
       rounds++;last=key
       try{await build(project);process.exitCode=0}catch(e){if(action!=='watch')throw e;process.exitCode=1;console.error(e.message)}
     }
     if(action!=='watch'||stop||rounds===max)break
     await sleep(1200)
   }while(!stop&&Date.now()<limit&&rounds<max)
 }
}finally{fs.rmdirSync(lock)}
