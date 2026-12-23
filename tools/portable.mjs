import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {inspect} from '../sdk/firmware.mjs'
import {read,requireThat as check} from '../sdk/base.mjs'
const build=process.argv[2]?path.resolve(process.argv[2]):null
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
process.argv.length=2
if(build||fs.existsSync('demo')||fs.existsSync('.local/images')){
 if(process.env.ESPVEX_ARCHIVE)process.argv.push(process.env.ESPVEX_ARCHIVE)
 await import('./install.mjs')
 if(build){
   process.argv.length=2
   process.argv.push('import',build)
   await import('./project.mjs')
 }else if(fs.existsSync('demo')){
   const info=inspect(fs.readFileSync('demo/demo.bin'))
   check(info.digest===read('demo/demo.json').digest&&info.chip==='esp32c3'&&info.project==='edge_probe','DEMO')
   fs.mkdirSync('.local/images',{recursive:true})
   for(const ext of ['bin','json']){
     const src='demo/demo.'+ext,dest='.local/images/demo.'+ext
     if(!fs.existsSync(dest))fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL)
     check(fs.readFileSync(dest).equals(fs.readFileSync(src)),'DEMO_CONFLICT')
   }
 }
}
process.env.ESPVEX_PORT||='42892'
await import('../serve.mjs')
