import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {requireThat as check} from '../sdk/base.mjs'
import {bundle} from '../sdk/projects.mjs'

const cwd=process.cwd()
const absolute=p=>path.resolve(cwd,p)
const env=process.env
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const version=fs.readFileSync('VERSION','utf8').trim()
const examples=new Map([
 ['edge',['esp32c3','GPIO A/B']],
 ['tilt',['esp32s3','IMU + LCD']],
 ['media',['esp32s3','DMA + WAV']],
 ['storage',['esp32s3','SDMMC','slot']],
 ['loop',['esp32s3','I2S','loop']],
 ['loop-c6',['esp32c6','I2S','loop']]
])
const help=`EspVex ${version}
espvex studio | doctor [firmware] | examples | install [archive]
espvex run <example|project> | test [example] | import <build> | rollback
espvex plugin list | plugin install <file> <sha256> | plugin remove <id>
Use an activated ESP-IDF 5.4.2 shell for builds. Set ESPVEX_READY for custom firmware.`
const arg=(...args)=>process.argv.splice(2,Infinity,...args)
const win=process.platform==='win32'
function missing(chip){
 const dirs=(env.PATH||'').split(path.delimiter).filter(Boolean)
 const tools=['cmake','ninja',...(chip?[chip==='esp32s3'?'xtensa-esp32s3-elf-gcc':'riscv32-esp-elf-gcc']:[])]
 const result=tools.filter(t=>!dirs.some(d=>fs.existsSync(path.join(d,t+(win?'.exe':'')))))
 if(!env.IDF_PATH||!fs.existsSync(path.join(env.IDF_PATH,'tools/cmake/project.cmake')))result.push('IDF_PATH')
 if(!env.IDF_PYTHON_ENV_PATH||!fs.existsSync(path.join(env.IDF_PYTHON_ENV_PATH,win?'Scripts/python.exe':'bin/python')))result.push('IDF_PYTHON_ENV_PATH')
 return result
}
async function install(file=env.ESPVEX_ARCHIVE){
 arg(...file?[absolute(file)]:[])
 await import('./install.mjs')
}
async function main([cmd='studio',name,...rest]){
 env.ESPVEX_PORT||='42892'
 for(const key of ['EXAMPLE','MEDIA','EDGE','TILT'])delete env['ESPVEX_'+key]
 if(cmd==='plugin'){
   if(name==='install'&&rest.length)rest[0]=absolute(rest[0])
   arg(name||'list',...rest)
   return import('./plugin.mjs')
 }
 check(!rest.length&&(!name||['doctor','run','test','install','import'].includes(cmd)),help)
 if(['help','--help','-h'].includes(cmd))return console.log(help)
 if(cmd==='--version')return console.log(version)
 if(cmd==='examples'){
   for(const [id,[chip,title,test]] of examples)console.log(id,chip,title,test?'console':'web')
   return
 }
 if(cmd==='doctor'){
   check(!name||name==='firmware',help)
   console.log('EspVex',version,process.platform,process.arch,process.version,'studio',env.ESPVEX_PORT)
   const {hashes}=await import('./hashes.mjs')
   const {sha}=await import('../sdk/base.mjs')
   const good=Object.entries(hashes).every(([file,digest])=>{
     const p=path.join('.local/runtime',file)
     return fs.existsSync(p)&&sha(fs.readFileSync(p))===digest
   })
   console.log(good?'Engine 1.6.0 verified':'Engine missing or modified. Run espvex install (curl + tar) in a clean workspace.')
   const needs=missing()
   console.log(needs.length?'Activate ESP-IDF 5.4.2. Missing '+needs.join(', '):'Build environment detected')
   for(const chip of ['esp32c3','esp32c6','esp32s3'])console.log(chip,missing(chip).length?'check toolchain':'detected')
   if(name&&(!good||missing(env.IDF_TARGET||'esp32s3').length))process.exitCode=1
   return
 }
 if(cmd==='install')return install(name)
 if(cmd==='test'&&!name){
   await import('../tests/fabric.mjs')
   return import('../tests/parallel.mjs')
 }
 if(cmd==='studio')env.ESPVEX_EXAMPLE='studio'
 else if(examples.has(name)&&['run','test'].includes(cmd)){
   const [chip,,test]=examples.get(name)
   env.IDF_TARGET=chip
   env.IDF_COMPONENT_MANAGER='0'
   const dir=name==='edge'?'example':'examples/'+(name==='loop-c6'?'loop':name)
   let out=env.ESPVEX_BUILD&&absolute(env.ESPVEX_BUILD)
   if(!out)check(!missing(chip).length,'Activate ESP-IDF 5.4.2. Missing '+missing(chip).join(', '))
   await install()
   if(!out){
     arg('example',dir)
     out=(await import('./project.mjs')).output
   }
   const image=bundle(out)
   check(image.manifest.chip===chip,'Wrong example chip')
   if(test||cmd==='test'&&name!=='edge'){
     arg(out,...test==='loop'?[chip]:[])
     return import('../tests/'+(test||name)+'.mjs')
   }
   if(cmd==='test'){
     const {configure}=await import('../workbench.mjs')
     const work=await configure({demo:name,image})
     try{
       check(work.cases.length>=2,'EDGE_CASES')
       for(const i of work.cases.keys())await work.run(i)
       return console.log('EDGE PASS')
     }finally{work.close()}
   }
   env.ESPVEX_EXAMPLE=name
   env['ESPVEX_'+name.toUpperCase()]=out
 }else{
   const legacy=!name&&fs.existsSync(absolute(cmd)+'/project_description.json')
   check(legacy||cmd==='rollback'||(['run','import'].includes(cmd)&&name),help)
   if(cmd==='run'){
     check(env.ESPVEX_READY?.trim(),'Set ESPVEX_READY to your startup UART marker')
     check(!missing().length,'Activate ESP-IDF 5.4.2 before running a project')
   }
   await install()
   if(cmd==='rollback')arg(cmd)
   else arg(cmd==='run'?'build':'import',absolute(legacy?cmd:name))
   await import('./project.mjs')
 }
 return import('../serve.mjs')
}
try{await main(process.argv.slice(2))}
catch(error){console.error(error.message);process.exitCode=1}
