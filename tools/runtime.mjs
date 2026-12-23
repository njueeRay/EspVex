import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {sha,requireThat as check} from '../sdk/base.mjs'
const source=process.argv[2]
check(source,'Provide the extracted www directory')
const hashes={
 'package.json':'3ca9d4afd21425087cf31893b8f9f63c81b0b8408db5e343ca76e5f8aa26ab9a',
 'pkg/esp_emu.js':'dc5a37b2d5f5027619569488dc2e38ffd68e0f20a80fd2ffce4c3cec1f1f6f2f',
 'pkg/esp_emu_bg.wasm':'a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5',
 'pkg/package.json':'c73982d00c16906c21faf943411068cc1afcefc9bf24831751c47ef0dd0cd730',
 'pkg/LICENSE':'2479c504896f5ab5ec061a0faf44ddb18411694ec69bb6294c01cc0d619db3ed',
 'vendor/esp_cosim_pb.js':'6fab7ee16cb1c3e6d4333fcf127f632a4f3a32f8423e73c3d94a61933e595d24'
}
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
