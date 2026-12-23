import {configure} from '../workbench.mjs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const active=fs.existsSync('.local/active.json')?JSON.parse(fs.readFileSync('.local/active.json')).current:null
const w=await configure({active}),id=process.argv[2]||'edge.direct-'+active.key
try{
 const initial=await w.boot(id)
 const rows=[initial]
 for(const a of ['a','off','b','off'])rows.push(await w.step(a))
 const trace=w.trace.read()
 const k=+initial.uart.match(/factor=(\d+)/)[1]
 assert.equal(rows.at(-1).count,k*3)
 assert(rows.every(r=>r.enabled&&r.output===r.count%2))
 const reset=await w.boot(id)
 assert.equal(reset.count,0)
 fs.writeFileSync('.local/debug.json',JSON.stringify({rows,trace,reset},null,2))
 console.log('DEBUG PASS',id,initial.digest,rows.map(r=>r.count))
}finally{w.close()}
