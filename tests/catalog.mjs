import fs from 'node:fs'
import assert from 'node:assert/strict'
import {registry,catalog,examples} from '../sdk/catalog.mjs'
import {wiring} from '../sdk/editor.mjs'
import {read} from '../sdk/base.mjs'
import '../tools/catalog.mjs'
import path from 'node:path'
import net from 'node:net'
import {once} from 'node:events'
import {doctor} from '../tools/doctor.mjs'
assert.equal(examples.size,6)
for(const e of examples.values()){
 assert(fs.readFileSync(e.dir+'/CMakeLists.txt','utf8').includes('project('+e.project+')'))
 if(e.mode==='console')assert(fs.existsSync('tests/'+e.driver+'.mjs'))
}
assert.throws(()=>catalog({...registry,examples:[...registry.examples,registry.examples[0]]}),/EXAMPLE_ID/)
assert.throws(()=>catalog({...registry,examples:[{...registry.examples[0],dir:'../other'}]}),/SOURCE/)
const sample=read('docs/boards/button.json')
assert.equal(wiring(sample).id,'user.button')
assert.throws(()=>wiring({...sample,pins:{button:99}}),/PIN_RANGE/)
console.log('CATALOG PASS')

assert(!fs.readdirSync('.').some(f=>/^G[0-9]+\.md$/i.test(f)),'Use version tags for milestone notes')
const docs=['README.md','CHANGELOG.md','CONTRIBUTING.md','packaging/release.md',...fs.readdirSync('docs',{recursive:true}).filter(n=>n.endsWith('.md')).map(n=>path.join('docs',n))]
for(const file of docs){
 const source=fs.readFileSync(file,'utf8')
 for(const [,href] of source.matchAll(/\]\(([^)\s]+)\)/g)){
   if(/^https?:/.test(href))continue
   const [rel,anchor]=href.split('#')
   const dest=path.resolve(path.dirname(file),rel||path.basename(file))
   assert(dest.startsWith(process.cwd()+path.sep)&&fs.existsSync(dest),file+' -> '+href)
   if(anchor){
     const headings=[...fs.readFileSync(dest,'utf8').matchAll(/^#+ (.+)$/gm)].map(m=>m[1].trim().toLowerCase().replaceAll(' ','-'))
     assert(headings.includes(anchor),file+' -> '+href)
   }
 }
}
const version=fs.readFileSync('VERSION','utf8').trim()
assert(fs.readFileSync('packaging/release.md','utf8').includes('EspVex '+version+' '))
assert(fs.readFileSync('packaging/Setup.cs','utf8').includes('EspVex-'+version+'"'))
const svg=fs.readFileSync('docs/assets/espvex.svg','utf8')
assert(!/script\b|href=|url\((?!#)/i.test(svg))
console.log('DOCS PASS',docs.length)

const server=net.createServer()
server.listen(0,'127.0.0.1')
await once(server,'listening')
const print=console.log,port=process.env.ESPVEX_PORT,exit=process.exitCode
try{
 process.env.ESPVEX_PORT=String(server.address().port)
 let report
 console.log=line=>{report=JSON.parse(line)}
 await doctor(['--json'],version)
 assert.equal(report.schema,1)
 assert.deepEqual(report.errors,['PORT_BUSY'])
 assert.equal(process.exitCode,1)
 assert(!JSON.stringify(report).includes(process.cwd()))
 await assert.rejects(doctor(['--invalid'],version),/doctor/)
}finally{
 server.close()
 console.log=print
 process.exitCode=exit
 if(port===undefined)delete process.env.ESPVEX_PORT
 else process.env.ESPVEX_PORT=port
}
console.log('DOCTOR PASS')
