import assert from 'node:assert/strict'
import {Touch} from '../models/library.mjs'
import {Interaction} from '../models/interaction.mjs'
import {execute,validateSteps} from '../sdk/scenario.mjs'
const touch=new Touch(),probe=new Interaction()
touch.onContactRead=()=>probe.read(3)
probe.begin('contact',1,'a')
touch.sample(1,1)
touch.transaction([2],0)
touch.transaction([4],1)
assert.equal(probe.snapshot('a',true).reads,0)
touch.transaction([1],3)
assert.equal(probe.snapshot('a',true).reads,1)
assert.equal(probe.snapshot('a',true).clicks,null)
probe.uart('EVX1 RE',4)
probe.uart('ADY\r\n',4)
probe.begin('release',5)
probe.begin('contact',6,'b')
probe.begin('contact',7,'a')
probe.uart('xEVX1 CLICK\nEVX1 CLI',8)
probe.uart('CK\n',9)
const s=probe.snapshot('c',true)
assert.equal(s.sequence,2)
assert.equal(s.injectedUs,6)
assert.equal(s.clicks,1)
assert(s.changed)
for(const steps of [[],[['exportCard']],[['contact',0,1,2]],[['contact',20,320,2]],
 [['tick',251]],[['power',1]],Array(5).fill(['power']),Array(97).fill(['tick']),[['tick','5']]])
 assert.throws(()=>validateSteps(steps),/SCENARIO/)
let boots=0
const args={identity:{card:'a'},steps:[['tick']],boot:()=>{boots++;return {}},step:()=>({frame:'b'})}
const expected=await execute(args)
await assert.rejects(execute({...args,expected,identity:{card:'b'}}),/SCENARIO_IDENTITY/)
assert.equal(boots,1)
await assert.rejects(execute({...args,expected,step:()=>({frame:'x'})}),/MISMATCH 1/)
console.log('INTERACTION PASS')
