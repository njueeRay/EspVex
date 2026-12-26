import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import {sha,chips} from '../sdk/base.mjs'
import {hashes} from './hashes.mjs'

const env=process.env,win=process.platform==='win32'
const isFile=p=>fs.statSync(p,{throwIfNoEntry:false})?.isFile()===true
function available(tool){
 return (env.PATH||'').split(path.delimiter).filter(Boolean).some(d=>{
   const file=path.join(d,tool+(win?'.exe':''))
   try{fs.accessSync(file,fs.constants.X_OK);return isFile(file)}catch{return false}
 })
}
export function missing(chip){
 const list=['cmake','ninja']
 if(chip)list.push(chip==='esp32s3'?'xtensa-esp32s3-elf-gcc':'riscv32-esp-elf-gcc')
 const result=list.filter(tool=>!available(tool))
 if(!env.IDF_PATH||!isFile(path.join(env.IDF_PATH,'tools/cmake/project.cmake')))result.push('IDF_PATH')
 if(!env.IDF_PYTHON_ENV_PATH||!isFile(path.join(env.IDF_PYTHON_ENV_PATH,win?'Scripts/python.exe':'bin/python')))result.push('IDF_PYTHON_ENV_PATH')
 return result
}
function portStatus(port){
 if(!Number.isInteger(port)||port<1||port>65535)return 'invalid'
 return new Promise(resolve=>{
   const server=net.createServer()
   server.once('error',e=>resolve(e.code==='EADDRINUSE'?'busy':'unavailable'))
   server.listen(port,'127.0.0.1',()=>server.close(()=>resolve('free')))
 })
}
export function engine(){
 let status='verified'
 for(const [file,digest] of Object.entries(hashes)){
   const p=path.join('.local/runtime',file)
   if(!isFile(p)){status='missing';continue}
   if(sha(fs.readFileSync(p))!==digest)return 'modified'
 }
 return status
}
export function idfVersion(){
 if(!env.IDF_PATH)return null
 const version=path.join(env.IDF_PATH,'tools/cmake/version.cmake')
 if(!isFile(version))return null
 const text=fs.readFileSync(version,'utf8')
 const parts=['MAJOR','MINOR','PATCH'].map(k=>text.match(new RegExp('IDF_VERSION_'+k+'\\s+"?(\\d+)'))?.[1])
 return parts.every(Boolean)?parts.join('.'):null
}
export async function doctor(args,version){
 const options=new Set(args)
 if(options.size!==args.length||args.some(x=>!['--json','--verbose','firmware','debug'].includes(x))||options.has('debug')&&options.has('firmware'))throw Error('doctor [firmware|debug] [--json] [--verbose]')
 const target=env.IDF_TARGET||'esp32s3'
 const mode=options.has('debug')?'debug':options.has('firmware')?'firmware':'studio'
 const tools=Object.fromEntries(Object.keys(chips).map(c=>[c,missing(c)]))
 const gdb=target==='esp32s3'?'xtensa-esp32s3-elf-gdb':'riscv32-esp-elf-gdb'
 const rom=!!env.ESP_ROM_ELF_DIR&&fs.statSync(env.ESP_ROM_ELF_DIR,{throwIfNoEntry:false})?.isDirectory()===true&&fs.readdirSync(env.ESP_ROM_ELF_DIR).some(n=>n.startsWith(target+'_')&&n.endsWith('.elf'))
 const port=Number(env.ESPVEX_PORT),state=await portStatus(port)
 const runtime=engine(),idf=idfVersion(),debuggerFound=available(gdb)
 const locked=fs.existsSync('.local/project.lock')
 const errors=[],tips=[]
 if(state!=='free')errors.push('PORT_'+state.toUpperCase())
 if(mode!=='studio'){
   if(!Object.hasOwn(chips,target))errors.push('IDF_TARGET')
   else errors.push(...tools[target])
   if(runtime!=='verified')errors.push('ENGINE_'+runtime.toUpperCase())
   if(locked)errors.push('PROJECT_LOCK')
 }
 if(mode==='debug'){
   if(!debuggerFound)errors.push(gdb)
   if(!rom)errors.push('ESP_ROM_ELF_DIR')
 }
 if(runtime!=='verified')tips.push('Run espvex install in a clean workspace. Preserve modified files.')
 if(idf!=='5.4.2'||!Object.hasOwn(tools,target)||tools[target].length)tips.push('Activate ESP-IDF 5.4.2 with the target compiler.')
 if(state!=='free')tips.push('Choose a free ESPVEX_PORT.')
 if(locked)tips.push('Check the active build before touching project.lock.')
 if(!rom||!debuggerFound)tips.push('Export the IDF debug tools and target ROM ELF directory.')
 const report={schema:1,version,mode,ok:!errors.length,target,runtime,idf,node:process.version,platform:process.platform,arch:process.arch,port,state,locked,tools,gdb,debuggerFound,rom,errors,tips}
 if(options.has('--json'))console.log(JSON.stringify(report))
 else{
   console.log('EspVex',version,mode,report.ok?'OK':'FAILED',target,'port',port,state)
   console.log('Engine 1.6.0',runtime,'IDF',idf||'unknown')
   if(errors.length)console.log('Missing or blocked:',errors.join(', '))
   if(options.has('--verbose'))console.log({tools,gdb,debuggerFound,rom,locked,node:process.version})
   for(const tip of tips)console.log('-',tip)
 }
 if(!report.ok)process.exitCode=1
}
