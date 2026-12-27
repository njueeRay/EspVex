// One contact lifetime plus its following idle interval. No raw UART or pixels retained.
export class Interaction {
 #tail=''
 #ready=false
 #sequence=0
 #active=false
 #start
 #last

 begin(action,us,frame){
   if(action==='contact'&&!this.#active){
     this.#active=true
     this.#start=frame
     this.#last={sequence:++this.#sequence,injectedUs:us,reads:0,clicks:this.#ready?0:null}
   }
   if(this.#active&&['release','native','logical'].includes(action)){
     this.#active=false
     this.#last.releaseUs=us
   }
 }
 read(us){
   if(!this.#active)return
   this.#last.firstReadUs??=us
   this.#last.reads++
 }
 uart(chunk,us){
   const lines=(this.#tail+chunk).split('\n')
   this.#tail=lines.pop().slice(-64)
   for(const line of lines){
     const token=line.replace(/\r$/,'')
     if(token==='EVX1 READY')this.#ready=true
     if(token==='EVX1 CLICK'&&this.#last?.clicks!=null){
       this.#last.firstClickUs??=us
       this.#last.clicks++
     }
   }
 }
 snapshot(frame,visible){
   if(this.#last)return {...this.#last,visible,changed:frame!==this.#start}
 }
}
