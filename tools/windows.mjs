// Optional private, writable mirror for a read-only portable distribution.
// Run with the original node.exe. Never mirror an installation's existing .local.
import path from 'node:path'
import fs from 'node:fs'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {sha,requireThat as check} from '../sdk/base.mjs'

const home=process.env.ESPVEX_DATA_HOME
if(!home)await import('./cli.mjs')
else{
 check(path.isAbsolute(home),'Expected absolute ESPVEX_DATA_HOME')
 const root=fileURLToPath(new URL('../',import.meta.url))
 const manifest=fs.readFileSync(path.join(root,'SBOM.spdx.json'))
 const data=path.resolve(home,'espvex-'+sha(manifest).slice(0,12))
 const relative=path.relative(root,data)
 check(relative.startsWith('..'+path.sep)||path.isAbsolute(relative),'Use a separate data directory')
 for(const entry of JSON.parse(manifest).files){
   const name=entry.fileName.slice(2)
   check(entry.fileName.startsWith('./')&&!/[\\:]/.test(name)&&
     name.split('/').every(s=>s&&s!=='.'&&s!=='..'&&s!=='.local'),'PACKAGE_PATH')
   if(name==='node.exe'||name==='EspVex.cmd')continue
   const source=path.join(root,name),target=path.join(data,name)
   const digest=entry.checksums.find(v=>v.algorithm==='SHA256').checksumValue
   if(!fs.existsSync(target)){
     fs.mkdirSync(path.dirname(target),{recursive:true})
     fs.copyFileSync(source,target,fs.constants.COPYFILE_EXCL)
   }
   check(sha(fs.readFileSync(target))===digest,'PACKAGE_COPY_MISMATCH')
 }
 await import(pathToFileURL(path.join(data,'tools/cli.mjs')))
}
