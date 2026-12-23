export function seed(){
 const b=Buffer.alloc(8*1024*1024)
 b.set([235,60,144]);b.write('SIM     ',3)
 const w=(i,v)=>b.writeUInt16LE(v,i)
 w(11,512);b[13]=1;w(14,1);b[16]=2;w(17,512);w(19,16384);b[21]=248;w(22,64);w(24,32);w(26,64)
 b[36]=128;b[38]=41;b.write('TESTCARD   FAT16   ',43);w(510,43605)
 for(const i of [512,65*512])b.set([248,255,255,255,255,255],i)
 b.write('KEEP    TXT',129*512);b[129*512+11]=32;w(129*512+26,2);w(129*512+28,9)
 b.write('protected',161*512)
 return b
}
export function marker(){
 const b=Buffer.alloc(640)
 for(let i=0;i<b.length;i+=4){b.writeInt16LE(1234,i);b.writeInt16LE(-2345,i+2)}
 return {periodUs:10000,block(seq){
   for(let j=0;j<b.length;j+=4)b.writeInt16LE(1234+seq%10000,j)
   return b
 }}
}
export function files(raw){
 const b=Buffer.from(raw),out={}
 if(!b.subarray(512,65*512).equals(b.subarray(65*512,129*512)))throw Error('FAT mismatch')
 const used=new Set()
 for(let i=129*512;i<161*512&&b[i];i+=32){
   if(b[i]===229||b[i+11]&24)continue
   const name=b.toString('ascii',i,i+11)
   if(name in out)throw Error('duplicate')
   const size=b.readUInt32LE(i+28),blocks=[]
   let c=b.readUInt16LE(i+26)
   while(c>=2&&c<65528){
     if(used.has(c)||c>=16225)throw Error('bad chain')
     used.add(c)
     blocks.push(b.subarray((159+c)*512,(160+c)*512))
     c=b.readUInt16LE(512+c*2)
   }
   if(Math.ceil(size/512)!==blocks.length)throw Error('bad length')
   out[name]=Buffer.concat(blocks).subarray(0,size)
 }
 return out
}
