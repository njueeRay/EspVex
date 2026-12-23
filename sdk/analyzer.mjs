import {requireThat as check} from './base.mjs'
export const lanes=['gpio','i2c','spi','i2s','uart','sd','adc']
export class Analyzer {
 constructor(limit=2048){
   check(Number.isInteger(limit)&&limit>=2&&limit<=16384,'LIMIT')
   this.ring=new Array(limit)
   this.total=0
   this.epoch=0
   this.offset=0
   this.last=0
 }
 resetClock(){
   this.offset=this.last+1
   this.epoch++
 }
 record(us,bus,label,level=null){
   check(Number.isSafeInteger(us)&&us>=0&&us+this.offset>=this.last&&lanes.includes(bus),'EVENT')
   this.last=this.offset+us
   const seq=this.total++
   this.ring[seq%this.ring.length]={seq,us:this.last,epoch:this.epoch,bus,label:String(label).slice(0,120),level}
 }
 read(bus='all',trigger=''){
   check(bus==='all'||lanes.includes(bus),'BUS')
   const dropped=Math.max(0,this.total-this.ring.length),events=[]
   for(let i=dropped;i<this.total;i++){
     const x=this.ring[i%this.ring.length]
     if(bus==='all'||bus===x.bus)events.push({...x})
   }
   const at=trigger?events.findIndex(x=>x.label.includes(trigger)):0
   return {dropped,total:this.total,events:at<0?[]:events.slice(at)}
 }
}
export function vcd(events){
 const pins=[...new Set(events.filter(x=>x.bus==='gpio'&&x.level!==null).map(x=>x.label))]
 const signals=pins.map((p,i)=>'$var wire 1 p'+i+' '+p.replace(/[^a-zA-Z0-9_]/g,'_')+' $end')
 const lines=['$timescale 1 us $end','$scope module pins $end',...signals,'$upscope $end','$enddefinitions $end']
 for(const x of events)if(x.bus==='gpio'&&x.level!==null)lines.push('#'+x.us,Number(!!x.level)+'p'+pins.indexOf(x.label))
 return lines.join('\n')+'\n'
}
