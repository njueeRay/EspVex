import fs from 'node:fs'
import {Workbench} from '../workbench.mjs'
import {selectPack,loadPack} from '../sdk/packs.mjs'
import {read,sha,requireThat as check} from '../sdk/base.mjs'
import {execute,validateSteps} from '../sdk/scenario.mjs'
import {register} from '../plugins/session.mjs'
import {seed} from '../models/fat.mjs'

const ticks=n=>Array.from({length:n},()=>['tick'])
const record=[['contact',100,160,203],['release'],...ticks(5)]
export const recipes={
 'short-touch':[['contact',50,160,149],['release',100],['inspectCard']],
 'eject':[...record,['inspectCard'],['eject'],...ticks(20),['inspectCard']],
 'double-power':[...record,['inspectCard'],['power'],['inspectCard'],['power'],['inspectCard'],...ticks(25),['inspectCard']]
}

export async function runScenario(build,pack,steps,expected,observe){
 const w=new Workbench()
 // Freeze the synthetic inputs. Never inherit a launcher card or PCM path.
 const card=seed(),pcm=Buffer.alloc(640,42)
 register(w,build,pack,{media:true,card,pcm,observe})
 const identity={board:sha(JSON.stringify(pack)),firmware:w.catalog[0].digest,card:sha(card),pcm:sha(pcm)}
 try{
   return await execute({identity,steps,expected,boot:()=>w.boot('szp.session'),step:(...args)=>w.step(...args)})
 }finally{w.close()}
}

export async function scenario([op,input,build,...rest],{absolute,install,help}){
 const saving=op==='record'
 check((saving||op==='replay')&&build&&rest.length>=Number(saving)&&rest.length<=Number(saving)+1,help)
 const out=saving&&absolute(rest.shift())
 if(out)check(!fs.existsSync(out),'SCENARIO_EXISTS')
 const key=rest[0]||'szp-s3'
 const pack=key.endsWith('.json')?loadPack(absolute(key)):selectPack(key)
 let steps,expected
 if(saving&&Object.hasOwn(recipes,input))steps=recipes[input]
 else{
   const file=absolute(input)
   check(fs.statSync(file).size<=262144,'SCENARIO_SIZE')
   const data=read(file)
   if(saving)steps=data
   else{
     check(data?.schema===1,'SCENARIO_SCHEMA')
     expected=data
     steps=data.steps
   }
 }
 validateSteps(steps)
 await install()
 const result=await runScenario(absolute(build),pack,steps,expected)
 const json=JSON.stringify(result)
 check(Buffer.byteLength(json)<=262144,'SCENARIO_SIZE')
 if(out)fs.writeFileSync(out,json,{flag:'wx',mode:0o600})
 console.log('SCENARIO PASS',op,steps.length,result.results.at(-1).frame)
}
