import {isDeepStrictEqual as same} from 'node:util'
import {requireThat as check} from './base.mjs'

// Pure data only. No scripts, inline media, file names or paths in the input language.
export function validateSteps(steps){
 check(Array.isArray(steps)&&steps.length>0&&steps.length<=96,'SCENARIO_LENGTH')
 let boots=0
 for(const step of steps){
   check(Array.isArray(step),'SCENARIO_STEP')
   const [action,ms,x,y]=step
   if(['power','primaryCard','readonlyCard','fullCard'].includes(action)){
     check(step.length===1&&++boots<=4,'SCENARIO_BOOT')
   }else if(action==='contact'){
     check(step.length===4&&Number.isInteger(x)&&x>=0&&x<320&&Number.isInteger(y)&&y>=0&&y<240,'SCENARIO_POINT')
   }else check(['tick','release','down','up','eject','inspectCard'].includes(action)&&
     (step.length===1||step.length===2&&action!=='inspectCard'),'SCENARIO_STEP')
   if(step.length>1)check(Number.isInteger(ms)&&ms>=1&&ms<=250,'SCENARIO_DURATION')
 }
}

// The adapter owns the guest and supplies the actual initial identity.
export async function execute({boot,step,identity,steps,expected}){
 validateSteps(steps)
 if(expected)check(expected.schema===1&&same(identity,expected.identity)&&same(steps,expected.steps)&&
   Array.isArray(expected.results)&&expected.results.length===steps.length+1,'SCENARIO_IDENTITY')
 const results=[]
 function sample(s){
   const result={frame:s.frame,visible:s.visible,errors:s.errors,cycles:s.cycles,us:s.us,
     media:s.mediaState,interaction:s.interaction,entries:s.entries}
   const row=JSON.parse(JSON.stringify(result))
   if(expected)check(same(row,expected.results[results.length]),'SCENARIO_MISMATCH '+results.length)
   results.push(row)
 }
 sample(await boot())
 for(const [action,ms,x,y] of steps)sample(await step(action,x===undefined?undefined:[x,y],ms===undefined?undefined:ms*1000))
 return {schema:1,identity,steps,results}
}
