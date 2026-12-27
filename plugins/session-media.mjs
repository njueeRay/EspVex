import {files,marker,seed} from '../models/fat.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'

// Per-session removable media. The guest owns FAT and any file formats.
// The second card is a complete FAT16 volume with one large allocation.
function full(){
 const b=seed(),root=129*512+32
 b.write('FILLER  DAT',root)
 b[root+11]=32
 b.writeUInt16LE(3,root+26)
 b.writeUInt32LE((16225-3)*512,root+28)
 for(const offset of [512,65*512])
   for(let c=3;c<16225;c++)b.writeUInt16LE(c===16224?65535:c+1,offset+c*2)
 return b
}

export class SessionMedia {
 slot='primary'
 cards={}
 inserted=true
 readonly=false
 receive=0
 transmit=0
 blocks=0
 constructor({observe,card,pcm}={}){
   check(!card||Buffer.isBuffer(card)&&card.length>=512&&card.length%512===0&&card.length<=32*1024*1024,'CARD_IMAGE')
   check(!pcm||Buffer.isBuffer(pcm)&&pcm.length>0&&pcm.length%640===0&&pcm.length<=8388608,'PCM_FORMAT')
   this.cards.primary=card?Buffer.from(card):seed()
   this.pcm=pcm&&Buffer.from(pcm)
   this.observe=observe
 }
 config(){
   const pcm=marker(),block=pcm.block
   pcm.block=i=>{
     const start=this.pcm?i%(this.pcm.length/640)*640:0
     const data=this.pcm?this.pcm.subarray(start,start+640):block(i)
     this.receive+=data.length
     this.observe?.('rx',data)
     return data
   }
   return {media:this.inserted?this.cards[this.slot]:undefined,transport:'sdmmc',ro:this.readonly,pcm}
 }
 connect(image,gate){
   image.audioGate=gate
   image.onAudio=data=>{
     this.blocks++
     this.transmit+=data.length
     this.observe?.('tx',data)
   }
 }
 save(image){
   if(this.inserted)this.cards[this.slot]=Buffer.from(image.e.sd_image())
 }
 change(image,action){
   this.save(image)
   if(this.inserted)image.e.sd_eject()
   this.inserted=action!=='eject'
   if(!this.inserted)return
   this.readonly=action==='readonlyCard'
   this.slot=action==='fullCard'?'full':'primary'
   this.cards[this.slot]??=full()
 }
 inspect(image){
   this.save(image)
   const raw=this.cards[this.slot]
   this.observe?.('card',Buffer.from(raw))
   // The directory inspector only understands the supplied FAT16 geometry.
   if(raw.length!==8388608||raw.toString('hex',11,24)!=='00020101000200020040f84000')return null
   let entries
   try{entries=files(raw)}catch{return null}
   this.observe?.('files',entries)
   return Object.entries(entries).map(([name,data])=>({name,size:data.length,sha:sha(data)}))
 }
 state(){
   return {blocks:this.blocks,slot:this.slot,readonly:this.readonly,inserted:this.inserted,rx:this.receive,tx:this.transmit}
 }
}
