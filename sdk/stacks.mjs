// Reconstruct the path actually executed, including callers still in Xtensa
// windows. Never guess return addresses by scanning stack data.
export class Calls{
 constructor(text){
   this.calls=new Map()
   this.returns=new Set()
   this.entries=new Set()
   this.paths=new Map()
   this.tasks=new Map()
   for(const row of text.split(/\r?\n/)){
     const loc=row.match(/^([\da-f]+)\s+.*\s(pxCurrentTCBs?)$/)
     if(loc)this.base=parseInt(loc[1],16)
     const head=row.match(/^([\da-f]+) <vPortTaskWrapper>:/)
     if(head)this.entries.add(parseInt(head[1],16))
     const m=row.match(/^\s*([\da-f]+):\s+([\da-f]+)\s+(callx?(?:0|4|8|12)|jalr?|c\.jalr?)\s+(.+)$/)
     if(m&&!/^(?:zero|x0),/.test(m[4])){
       const pc=parseInt(m[1],16)
       this.calls.set(pc,pc+m[2].length/2)
       this.returns.add(this.calls.get(pc))
     }
   }
 }
 task(cpu,h){
   if(!this.base)return 'cpu'+h
   return Buffer.from(cpu.read_memory(this.base+4*h,4)).readUInt32LE()
 }
 observe(cpu,h,pc,next){
   if(pc===next)return
   const ret=this.calls.get(pc)
   const entry=this.entries.has(next)
   let state=this.tasks.get(h)
   const returning=this.returns.has(next)
   if(entry||ret||!state||returning){
     const id=this.task(cpu,h)
     if(entry||!this.paths.has(id))this.paths.set(id,{frames:[],complete:entry})
     state=this.paths.get(id)
     this.tasks.set(h,state)
   }
   if(entry)return
   if(ret&&next!==ret){
     if(state.frames.length>=256){state.frames.shift();state.complete=false}
     state.frames.push({pc,returnPC:ret})
   }else if(returning){
     const index=state.frames.findLastIndex(f=>f.returnPC===next)
     if(index>=0)state.frames.length=index
   }
 }
 trace(cpu,h){
   const state=this.paths.get(this.task(cpu,h))
   return {complete:!!state?.complete,pcs:[cpu.hart_pc(h),...(state?.frames||[]).slice().reverse().map(f=>f.pc)]}
 }
}
