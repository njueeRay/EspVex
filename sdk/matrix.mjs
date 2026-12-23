import {requireThat as check} from './base.mjs'
// A suite selects only compatible sets. Missing board or firmware data fails closed.
export function expand(suites,images,oracles){
 const cases=[]
 for(const {boards,firmware,steps,oracle} of suites){
   check(Array.isArray(boards)&&boards.length&&Array.isArray(firmware)&&firmware.length&&Array.isArray(steps)&&steps.length,'EMPTY_AXIS')
   check(oracles.has(oracle),'UNKNOWN_ORACLE')
   for(const board of boards)for(const key of firmware){
     check(images.has(key),'UNKNOWN_IMAGE')
     cases.push({id:board+'@'+key,board,firmware:images.get(key),steps:[...steps],
       oracle:states=>oracles.get(oracle)(states,board,key)})
   }
 }
 return cases
}
export async function run(platform,cases,save){
 check(cases.length>0&&new Set(cases.map(c=>c.id)).size===cases.length,'EMPTY_OR_DUPLICATE_CASE')
 const rows=[]
 for(const c of cases){
   const row={id:c.id,board:c.board,digest:c.firmware.digest,steps:c.steps,states:[],status:'running'}
   rows.push(row)
   let session
   try {
     session=await platform.open(c.board,c.firmware)
     row.info=session.info
     row.boardSha=session.boardSha
     row.states.push(session.initial)
     for(const step of c.steps)row.states.push(await session.step(step))
     check(await c.oracle(row.states)===true,'ORACLE')
     row.status='passed'
   }catch(e){row.status='failed';row.error=e.stack}
   finally{
     session?.close()
     await save(rows)
   }
 }
 check(rows.every(r=>r.status==='passed'),'MATRIX_FAILED')
 return rows
}
