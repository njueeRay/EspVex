// Fetch only at the preparation boundary. IDF builds have no network access.
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,mkdtempSync,renameSync,existsSync,rmSync} from 'node:fs'
import {sha,requireThat as check} from '../sdk/base.mjs'

const root='.local/deps',dir='lvgl-9.5.0'
const digest='34a955cdf3a2d005507b704e87357af669a114523b6d3f77b5344fdc68717bc6'
mkdirSync(root,{recursive:true})
const tmp=mkdtempSync(root+'/prepare-')
const archive=tmp+'/lv.tar.gz'
try{
 check(!existsSync(root+'/'+dir),'LVGL_ALREADY_EXISTS')
 execFileSync('curl',['-fsSL','--proto','=https','--retry','2','--max-time','180',
   'https://codeload.github.com/lvgl/lvgl/tar.gz/refs/tags/v9.5.0','-o',archive],{timeout:550000})
 check(sha(readFileSync(archive))===digest,'LVGL_DIGEST')
 execFileSync('tar',['-xzf',archive,'-C',tmp,...['src','lvgl.h','lvgl_private.h','lv_version.h',
   'examples','LICENCE.txt'].map(f=>dir+'/'+f)],{timeout:90000})
 renameSync(tmp+'/'+dir,root+'/'+dir)
 console.log(dir,digest)
}finally{rmSync(tmp,{recursive:true,force:true})}
