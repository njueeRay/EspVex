import {requireThat as check} from '../sdk/base.mjs'

// Byte-addressed, page-wrapping I2C storage. No simulated programming delay.
export class PageEEPROM{
 constructor({size=256,page=8,readonly=false}={}){
   check(Number.isInteger(size)&&size>0&&size<=256&&Number.isInteger(page)&&page>0&&size%page===0,'EEPROM_GEOMETRY')
   this.memory=new Uint8Array(size).fill(255)
   this.page=page
   this.readonly=readonly
   this.ptr=0
 }
 transaction(bytes,n=0){
   check(Number.isInteger(n)&&n>=0&&n<=4096,'EEPROM_LENGTH')
   const size=this.memory.length
   if(bytes.length)this.ptr=bytes[0]%size
   if(!this.readonly){
     const base=this.ptr-this.ptr%this.page
     for(let i=1;i<bytes.length;i++){
       this.memory[this.ptr]=bytes[i]
       this.ptr=base+(this.ptr+1)%this.page
     }
   }
   const result=new Uint8Array(n)
   for(let i=0;i<n;i++){
     result[i]=this.memory[this.ptr]
     this.ptr=(this.ptr+1)%size
   }
   return result
 }
}
