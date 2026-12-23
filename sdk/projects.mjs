import fs from 'node:fs'
import path from 'node:path'
import {read,sha,requireThat as check} from './base.mjs'
import {discover} from './idf.mjs'

export function locate(source){
 const base=fs.realpathSync(source)
 const valid=p=>fs.existsSync(path.join(p,'CMakeLists.txt'))&&/project\.cmake/.test(fs.readFileSync(path.join(p,'CMakeLists.txt'),'utf8'))
 if(valid(base))return base
 const matches=fs.readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.name.startsWith('.')&&!d.isSymbolicLink()).map(d=>path.join(base,d.name)).filter(valid)
 check(matches.length===1,'PROJECT_MISSING_OR_AMBIGUOUS')
 return matches[0]
}

export function bundle(build){
 const root=fs.realpathSync(build)
 const {manifest,bin}=discover(root)
 const p=read(path.join(root,'project_description.json'))
 const elf=fs.realpathSync(path.resolve(root,p.app_elf))
 check(path.dirname(elf)===root,'ELF_PATH')
 const elfHash=sha(fs.readFileSync(elf))
 check(bin.subarray(manifest.appOffset+176,manifest.appOffset+208).toString('hex')===elfHash,'ELF_MISMATCH')
 return {manifest,bin,elf,elfHash}
}

export function changeKey(root){
 const paths=[]
 function walk(p){
   for(const e of fs.readdirSync(p,{withFileTypes:true})){
     if(e.name.startsWith('.')||e.isSymbolicLink()||/^build($|[-_])/.test(e.name))continue
     const full=path.join(p,e.name)
     if(e.isDirectory())walk(full)
     else if(e.isFile()&&(/\.(c|cpp|cc|h|hpp|s|cmake|csv|ld|yml|txt)$/i.test(e.name)||/^(sdkconfig|Kconfig)/.test(e.name)))paths.push([full,sha(fs.readFileSync(full))])
   }
 }
 walk(root)
 return sha(JSON.stringify(paths.sort()))
}
