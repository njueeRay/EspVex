import {requireThat as check} from '../sdk/base.mjs'

// Deterministic raw samples. The producer decides when the next sample arrives.
export class MotionSensor{
 constructor(){this.reset()}
 reset(){
   this.reg=Buffer.alloc(256)
   this.reg[0]=5;this.reg[1]=1;this.ptr=0
   this.sample([6400,0,0,8192,0,0,0])
 }
 sample(values){
   check(Array.isArray(values)&&values.length===7&&values.every(x=>Number.isInteger(x)&&x>=-32768&&x<=32767),'MOTION_SAMPLE')
   values.forEach((x,i)=>this.reg.writeInt16LE(x,0x33+i*2))
   this.reg[0x2e]=this.reg[8]&3
 }
 transaction(write,n=0){
   if(write.length)this.ptr=write[0]
   if(this.ptr===0x60&&write[1]===0xb0)this.reset()
   else if(this.ptr>=2&&this.ptr<=8&&write.length>1){
     this.reg[this.ptr]=write[1]
     this.reg[0x2e]=this.reg[8]&3
   }
   const data=Buffer.alloc(n)
   for(let i=0;i<n;i++){
     data[i]=this.reg[this.ptr]
     if(this.reg[2]&64)this.ptr=(this.ptr+1)&255
   }
   return data
 }
}

const sum=bytes=>bytes.reduce((a,v)=>(a+v)&255,0)
const ack=[0,0,255,0,255,0]
function frame(data){
 return [0,0,255,data.length,(-data.length)&255,...data,(-sum(data))&255,0]
}

// Normal I²C frames only. No RF, keys, authentication or real tag data.
export class ContactlessReader{
 constructor(){this.queue=[];this.uid=null}
 present(uid){
   check(uid===null||(Array.isArray(uid)&&[4,7].includes(uid.length)&&uid.every(v=>Number.isInteger(v)&&v>=0&&v<=255)),'TAG')
   this.uid=uid?.slice()??null
 }
 transaction(write,n=0){
   if(write.length){
     const b=Array.from(write)
     this.queue=[]
     if(b.length===6&&ack.every((v,i)=>v===b[i]))return Buffer.alloc(n)
     const len=b[3]
     if(len>=2&&b.length===len+7&&b[0]===0&&b[1]===0&&b[2]===255&&
       !((len+b[4])&255)&&b[5]===0xd4&&sum(b.slice(5,-1))===0&&b.at(-1)===0){
       const op=b[6]
       const tag=this.uid?[1,1,0,4,0,this.uid.length,...this.uid]:[0]
       const payload=new Map([[2,[50,1,6,7]],[0x12,[]],[0x14,[]],[0x32,[]],[0x4a,tag]]).get(op)
       this.queue=[ack,frame(payload?[0xd5,op+1,...payload]:[0x7f])]
     }
   }
   const out=Buffer.alloc(n)
   if(n&&this.queue.length){
     out[0]=1
     if(n>1){
       const msg=this.queue[0]
       out.set(msg.slice(0,n-1),1)
       if(n>msg.length)this.queue.shift()
     }
   }
   return out
 }
}
