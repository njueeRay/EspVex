import fs from 'node:fs'
import path from 'node:path'
import {read,sha,requireThat as check} from './base.mjs'
import {assemble,inspect} from './firmware.mjs'

export function discover(dir){
 const base=fs.realpathSync(dir)
 const candidates=[base,...fs.readdirSync(base,{withFileTypes:true})
   .filter(e=>e.isDirectory()&&!e.isSymbolicLink()&&/^build($|[-_])/.test(e.name))
   .map(e=>path.join(base,e.name))]
 const valid=candidates.filter(d=>['flasher_args.json','project_description.json'].every(f=>fs.existsSync(path.join(d,f))))
 check(valid.length===1,'BUILD_MISSING_OR_AMBIGUOUS')
 const root=valid[0]
 function meta(name){
   const f=path.join(root,name)
   check(path.dirname(fs.realpathSync(f))===root,'META_PATH')
   return read(f)
 }
 const p=meta('project_description.json'),args=meta('flasher_args.json')
 const bin=assemble(root),info=inspect(bin)
 check(p.project_name===info.project&&p.target===info.chip&&p.project_version===info.version,'METADATA_MISMATCH')
 check(args.extra_esptool_args?.chip===info.chip&&args.app?.file===p.app_bin&&
  args.flash_files[args.app.offset]===p.app_bin&&Number(args.app.offset)===info.appOffset,'APP_MISMATCH')
 for(const key of ['app','bootloader','partition-table']){
   const entry=args[key]
   check(entry&&String(entry.encrypted)==='false'&&args.flash_files[entry.offset]===entry.file,'FLASH_METADATA')
 }
 check(Number(args.bootloader.offset)===0&&Number(args['partition-table'].offset)===0x8000,'FLASH_LAYOUT')
 return {bin,manifest:{...info,idf:p.git_revision,bytes:bin.length,map:sha(JSON.stringify(args.flash_files))}}
}
