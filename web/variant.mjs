// Translate the test stimuli, preserving logical states and the original assertions.
export function variant(source,id,lines,media,addresses){
 const pack=structuredClone(source)
 const {board,spec,steps}=pack
 const old=spec.lines
 const resolve=addr=>spec.parts.find(p=>p.bus==='ctrl'&&p.addr===addr)
 for(const step of steps){
   if(step[0]==='gpio'&&step[1]===old.backlight.gpio){
     step[1]=lines.backlight.gpio
     if(step[2]!==null)step[2]^=+(old.backlight.activeLow!==lines.backlight.activeLow)
   }
   if(step[0]!=='i2c'||step[1]!=='ctrl')continue
   const part=resolve(step[2])
   if(!part)continue
   step[2]=addresses[part.id]
   if(part.id!=='io'||!/^0[13][0-9a-f]{2}$/i.test(step[3]))continue
   const config=step[3].startsWith('03'),value=parseInt(step[3].slice(2),16)
   const mask=(1<<old.select.bit)|(1<<old.amp.bit)
   let next=config?value|mask:value&~mask
   for(const key of ['select','amp']){
     const from=old[key],to=lines[key]
     const bit=((value>>from.bit)&1)^+(!config&&from.activeLow!==to.activeLow)
     next=(next&~(1<<to.bit))|(bit<<to.bit)
   }
   step[3]=step[3].slice(0,2)+next.toString(16).padStart(2,'0')
 }
 for(const p of spec.parts)if(p.bus==='ctrl')p.addr=addresses[p.id]
 spec.lines=lines
 Object.assign(board,{id,bsp:1,media,title:id+' · S3'})
 return pack
}
