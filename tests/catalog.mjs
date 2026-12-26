import fs from 'node:fs'
import assert from 'node:assert/strict'
import {registry,catalog,examples} from '../sdk/catalog.mjs'
import {wiring} from '../sdk/editor.mjs'
import {read} from '../sdk/base.mjs'
import '../tools/catalog.mjs'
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
