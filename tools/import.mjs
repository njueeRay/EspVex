import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {discover} from '../sdk/index.mjs'
import {sha} from '../sdk/base.mjs'
import path from 'node:path'
const [dir,name]=process.argv.slice(2)
if(!dir||!/^[a-z][a-z0-9-]{0,22}$/.test(name||''))throw Error('node tools/import.mjs BUILD NAME')
const {bin,manifest}=discover(path.resolve(dir))
const dest=fileURLToPath(new URL('../.local/images/',import.meta.url))
fs.mkdirSync(dest,{recursive:true})
const entries=[['bin',bin],['json',Buffer.from(JSON.stringify(manifest,null,2))]]
for(const [ext,data] of entries){
 const file=dest+name+'.'+ext
 if(fs.existsSync(file)){
   if(sha(fs.readFileSync(file))!==sha(data))throw Error('VERSION_CONFLICT')
 }else fs.writeFileSync(file,data,{flag:'wx'})
}
console.log(name,manifest.digest)
