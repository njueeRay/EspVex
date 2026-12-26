import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {sha,requireThat as check} from '../sdk/base.mjs'
const source=process.argv[2]
check(source,'Provide the extracted www directory')
import {hashes} from './hashes.mjs'
const root=fileURLToPath(new URL('../.local/runtime/',import.meta.url))
const verified=new Map()
for(const [key,expected] of Object.entries(hashes)){
 const bytes=fs.readFileSync(join(source,key))
 check(sha(bytes)===expected,'SOURCE '+key)
 if(fs.existsSync(join(root,key)))check(sha(fs.readFileSync(join(root,key)))===expected,'CONFLICT '+key)
 else verified.set(key,bytes)
}
for(const dir of ['pkg','vendor'])fs.mkdirSync(join(root,dir),{recursive:true})
for(const [key,data] of verified)fs.writeFileSync(join(root,key),data,{flag:'wx'})
console.log('ESP Emulator 1.6.0 runtime verified')
