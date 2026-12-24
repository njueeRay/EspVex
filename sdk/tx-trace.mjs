import {requireThat as check} from './base.mjs'

// Parse a complete capture, tolerating unrelated boot and diagnostic messages.
export function txTrace(log){
 const events=[],elapsed=[]
 let pending=false,done=false
 for(const line of log.split(/\r?\n/)){
   if(!/^(PARLIO |TX )/.test(line))continue
   check(!done,'TRACE_TRAILING')
   if(line==='PARLIO PASS'||line==='TX complete'){
     check(!pending&&events.length===3,'TRACE_INCOMPLETE')
     done=true
     continue
   }
   const begin=line.match(/^PARLIO begin (\d+) status=[0-9a-fA-F]+$/)
   if(begin){
     check(!pending&&+begin[1]===events.length,'TRACE_BEGIN')
     pending=true
     continue
   }
   const end=line.match(/^PARLIO done (\d+) callbacks=(\d+) elapsed_us=(\d+)$/)
   const tx=line.match(/^TX (\d+) callback (\d+)$/)
   check(end?pending&&+end[1]===events.length:tx&&!pending&&+tx[1]===events.length+1,'TRACE_ORDER')
   const count=Number((end||tx)[2])
   check(count===events.length+1,'TRACE_CALLBACK')
   events.push(count)
   if(end)elapsed.push(Number(end[3]))
   pending=false
 }
 check(done&&(elapsed.length===0||elapsed.length===3),'TRACE_INCOMPLETE')
 return {events,elapsed}
}

export function compareTx(board,guest){
 check(/^[a-f0-9]{64}$/.test(board.digest)&&guest.digest===board.digest,'TRACE_IMAGE')
 const a=txTrace(board.log),b=txTrace(guest.log)
 check(a.elapsed.length===b.elapsed.length,'TRACE_PROTOCOL')
 return {digest:board.digest,callbacks:a.events,boardUs:a.elapsed,guestUs:b.elapsed}
}
