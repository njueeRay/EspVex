import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve,join} from 'node:path'
import {sha,requireThat as check} from '../sdk/base.mjs'
const root=fileURLToPath(new URL('../.local/',import.meta.url))
fs.mkdirSync(root,{recursive:true})
const tarball='esp-emu-1.6.0-wasm.tar.gz'
const digest='781d255ed43d25341c14ee420b4c8ee2d0d80e7c4a7a2287e4abdbd0567e568b'
const dest=join(root,'runtime')
const input=process.argv[2]
if(!input&&fs.existsSync(join(dest,'pkg/esp_emu_bg.wasm'))){
 process.argv[2]=dest
}else{
 const tmp=fs.mkdtempSync(join(root,'install-'))
 try{
   const archive=input?resolve(input):join(tmp,tarball)
   if(!input){
     const opts={windowsHide:true,timeout:100000,stdio:'ignore'}
     try{
       execFileSync(process.platform==='win32'?'curl.exe':'curl',
        ['-q','-fsSL','--proto','=https','--proto-redir','=https','--max-time','90','--max-filesize','12582912',
         '-o',archive,'https://github.com/espressif/esp-emulator/releases/download/v1.6.0/'+tarball],opts)
     }catch{
       console.warn('curl failed. Trying GitHub CLI once.')
       try{
         execFileSync(process.platform==='win32'?'gh.exe':'gh',
          ['release','download','v1.6.0','-R','github.com/espressif/esp-emulator','-p',tarball,'-O',archive,'--clobber'],
          {...opts,env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}})
       }catch{throw Error('Download failed. Use espvex install <path to '+tarball+'>')}
     }
   }
   check(fs.statSync(archive).size<=12582912,'ARCHIVE_SIZE')
   check(sha(fs.readFileSync(archive))===digest,'ARCHIVE_DIGEST')
   execFileSync('tar',['-xzf',archive,'-C',tmp],{windowsHide:true,timeout:30000})
   const paths=fs.readdirSync(tmp,{recursive:true}).filter(p=>p.replaceAll('\\','/').endsWith('www/pkg/esp_emu.js'))
   check(paths.length===1,'RELEASE_LAYOUT')
   process.argv[2]=resolve(tmp,paths[0],'../..')
   await import('./runtime.mjs')
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
await import('./runtime.mjs')
