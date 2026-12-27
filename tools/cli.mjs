import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {requireThat as check} from '../sdk/base.mjs'
import {bundle} from '../sdk/projects.mjs'
import {examples} from '../sdk/catalog.mjs'
import {doctor,missing} from './doctor.mjs'

const cwd=process.cwd()
const absolute=p=>path.resolve(cwd,p)
const env=process.env
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const version=fs.readFileSync('VERSION','utf8').trim()
const help=`EspVex ${version}
espvex studio | doctor [firmware|debug] [--json] [--verbose] | examples | install [archive]
espvex prepare-lvgl | run voice [--card image] [--pcm raw] [--save-card new-image]
espvex run <example|project> | test [example] | import <build> | rollback
espvex scenario record <short-touch|eject|double-power|steps.json> <build> <new.json> [board]
espvex scenario replay <capture.json> <build> [board]
espvex card-diff <image> <NAME.EXT> <copy>
espvex board list | board create <dir> [template] | board validate|install <path> | board export <id> <file> | board remove <id> | board report <id|file> | board generate <id|file> <dir>
espvex test --board <id> [--firmware|--media] | studio --board <id> | run --board <id> [project|--media|--session <project-or-build> [--media [--card image] [--pcm raw] [--save-card new-image]]]
espvex plugin list | plugin install <file> <sha256> | plugin remove <id>
Use an activated ESP-IDF 5.4.2 shell for builds. Set ESPVEX_READY for custom firmware.`
const arg=(...args)=>process.argv.splice(2,Infinity,...args)
async function install(file=env.ESPVEX_ARCHIVE){
 arg(...file?[absolute(file)]:[])
 await import('./install.mjs')
}
async function main([cmd='studio',name,...rest]){
 env.ESPVEX_PORT||='42892'
 for(const key of ['PACK','EXAMPLE','MEDIA','EDGE','TILT','SESSION'])delete env['ESPVEX_'+key]
 if(cmd==='prepare-lvgl'&&!name)return import('../tests/fetch-lvgl.mjs')
 if(cmd==='run'&&name==='voice'){
   env.ESPVEX_LVGL_DIR=path.resolve('.local/deps/lvgl-9.5.0')
   check(fs.existsSync(path.join(env.ESPVEX_LVGL_DIR,'lvgl.h')),'Run espvex prepare-lvgl')
   env.ESPVEX_LVGL_DIR=fs.realpathSync(env.ESPVEX_LVGL_DIR)
   return (await import('./boards.mjs')).boards(['run','--board','szp-s3','--session',fs.realpathSync('examples/voice'),'--media',...rest],{arg,absolute,install,help})
 }
 if(cmd==='scenario')return (await import('./scenario.mjs')).scenario([name,...rest],{absolute,install,help})
 if(cmd==='card-diff')return (await import('./card-diff.mjs')).cardDiff([name,...rest].map((v,i)=>i===1?v:absolute(v)))
 if(cmd==='board'||name==='--board')return (await import('./boards.mjs')).boards([cmd,name,...rest],{arg,absolute,install,help})
 if(cmd==='doctor')return doctor(process.argv.slice(3),version)
 if(cmd==='plugin'){
   if(name==='install'&&rest.length)rest[0]=absolute(rest[0])
   arg(name||'list',...rest)
   return import('./plugin.mjs')
 }
 check(!rest.length&&(!name||['run','test','install','import'].includes(cmd)),help)
 if(['help','--help','-h'].includes(cmd))return console.log(help)
 if(cmd==='--version')return console.log(version)
 if(cmd==='examples'){
   for(const {id,chip,title,mode} of examples.values())console.log(id,chip,title,mode)
   return
 }
 if(cmd==='install')return install(name)
 if(cmd==='test'&&!name){
   await import('../tests/fabric.mjs')
   return import('../tests/parallel.mjs')
 }
 if(cmd==='studio')env.ESPVEX_EXAMPLE='studio'
 else if(examples.has(name)&&['run','test'].includes(cmd)){
   const {chip,project,mode,driver,dir}=examples.get(name)
   const test=mode==='console'?driver:null
   env.IDF_TARGET=chip
   env.IDF_COMPONENT_MANAGER='0'
   let out=env.ESPVEX_BUILD&&absolute(env.ESPVEX_BUILD)
   if(!out)check(!missing(chip).length,'Activate ESP-IDF 5.4.2. Missing '+missing(chip).join(', '))
   await install()
   if(!out){
     arg('example',dir)
     out=(await import('./project.mjs')).output
   }
   const image=bundle(out)
   check(image.manifest.chip===chip&&image.manifest.project===project,'Wrong example project or chip')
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
