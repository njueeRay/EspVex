import fs from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {configure} from '../workbench.mjs'
import {read,sha} from '../sdk/base.mjs'

const [record,bin,manifest]=process.argv.slice(2).map(p=>resolve(p))
const {schema,state,trace}=read(record)
assert.equal(schema,1)
assert(Array.isArray(trace)&&trace.length>=1&&trace.length<=256,'Expected 1–256 recorded states')
assert.equal(trace[0].action,'boot','Export an interactive session starting at boot')
let upload=null
if(state.custom){
 const bytes=fs.readFileSync(bin)
 assert.equal(sha(bytes),state.digest)
 upload={...manifest?read(manifest):{auto:true},data:bytes.toString('base64')}
}
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const work=await configure({replayKey:'fw-'+state.digest.slice(0,16)})
function compare(actual,expected){
 for(const key of ['us','frame','count','rec','mode'])assert.equal(actual[key],expected[key],key)
}
try{
 let current=await work.boot(state.id,trace[0].mode,upload)
 assert.equal(current.digest,state.digest)
 assert.equal(current.boardSha,state.boardSha)
 compare(current,trace[0])
 for(const row of trace.slice(1)){
   current=await work.step(row.action)
   compare(current,row)
 }
 compare(current,state)
 assert.deepEqual(current.files,state.files)
 console.log('Replay matched',state.id,trace.length)
}finally{work.close()}
