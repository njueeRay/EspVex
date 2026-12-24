import fs from 'node:fs'
import {join} from 'node:path'
import {requireThat as check,sha} from './base.mjs'

// Public upstream releases. Keep baseline comparisons separate from the
// application's singleton and from the optional, version-specific C6 hooks.
const known=[
 ['1.5.0','c6b2b78338c51d62d6785ac49a9051503b495045905d554e0e7a6fc32794385f','092fdade3c479b419f0bf10cbdf0fe231dddd4e95795847196fb0f056e72994d'],
 ['1.6.0','dc5a37b2d5f5027619569488dc2e38ffd68e0f20a80fd2ffce4c3cec1f1f6f2f','a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5']
]
export async function baselineEngine(dir){
 const js=fs.readFileSync(join(dir,'esp_emu.js'))
 const wasm=fs.readFileSync(join(dir,'esp_emu_bg.wasm'))
 const glue=sha(js),digest=sha(wasm)
 const pair=known.find(([,a,b])=>a===glue&&b===digest)
 check(pair,'ENGINE_PAIR')
 // Import only the bytes just verified, never a sibling package or loader.
 const {initSync,WasmEmulator}=await import('data:text/javascript;base64,'+js.toString('base64'))
 initSync({module:wasm})
 return Object.freeze({version:pair[0],digest,create(chip){
   check(['esp32c3','esp32c6','esp32s3'].includes(chip),'CHIP')
   return new WasmEmulator(chip)
 }})
}
