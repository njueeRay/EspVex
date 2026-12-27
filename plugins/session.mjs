import {Interaction} from '../models/interaction.mjs'
import {SessionMedia} from './session-media.mjs'
import {Image} from '../drivers/cosim.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'
import {inspect,assemble} from '../sdk/firmware.mjs'
import {verifyBsp,pins} from '../sdk/bsp.mjs'
import {selectPack} from '../sdk/packs.mjs'
import {circuit} from './szp.mjs'
import {png} from '../models/png.mjs'

import {rotate,axes} from '../models/coordinates.mjs'

// Only carry the default NVS partition across an explicit power cycle.
// Keep the bootloader, executable, partition table and any OTA metadata immutable.
function restoreNvs(bytes,flash){
 for(let p=0x8000;bytes.readUInt16LE(p)===0x50aa;p+=32){
   if(bytes[p+2]!==1||bytes[p+3]!==2||bytes.toString('hex',p+12,p+16)!=='6e767300')continue
   const start=bytes.readUInt32LE(p+4),end=start+bytes.readUInt32LE(p+8)
   check(end<=flash.length&&end<=bytes.length,'NVS_RANGE')
   bytes.set(flash.subarray(start,end),start)
   return true
 }
 return false
}

const id='szp.session'
const actions=['tick','down','up','press','prev','next','sample','contact','release','native','logical','axes','power','off','restore']

// No UART protocol. Only the guest writes pixels, reads GPIO and polls sensors.
export function register(work,dir,pack=selectPack(process.env.ESPVEX_PACK||'szp-s3'),{media=false,diagnostics=true,observe,card,pcm,exportCard}={}){
 const bin=assemble(dir),fw=inspect(bin)
 check(pack.board.adapter==='szp'&&fw.chip==='esp32s3','PACK_IMAGE')
 const bsp=verifyBsp(pack,bin.subarray(fw.appOffset,fw.appEnd))
 check(!media||pack.board.media,'PACK_MEDIA_UNAVAILABLE')
 const {sda,scl,dc,mosi,clk,bl}=pins(pack)
 const wiring=media?pins(pack):{sda,scl,dc,mosi,clk,bl}
 const touchEnabled=pack.spec.parts.some(p=>p.id==='touch')
 const supported=actions.filter(a=>touchEnabled||!['contact','release','native','logical'].includes(a))
 if(media)supported.push('inspectCard','eject','primaryCard','readonlyCard','fullCard')
 if(media&&exportCard)supported.push('exportCard')
 const inputs=media?{card:card?sha(card):'seed-v1',pcm:pcm?sha(pcm):'marker-v1'}:undefined
 const meta={id,chip:fw.chip,board:pack.board.id,project:fw.project,label:pack.board.title.split(' · ')[0],
   adapter:'session',title:fw.project,pins:{...wiring,boot:0},services:[]}
 work.add(meta,bin,({trace,mode,upload})=>({
   abi:1,capabilities:['session'],
   validate(){check(mode==='normal'&&!upload,'SESSION_IMAGE')},
   create(b,info,bytes){
     const storage=media?new SessionMedia({observe,card,pcm}):null
     let native=media||process.env.ESPVEX_TOUCH_NATIVE==='1',cycles=0,retained=false
     let guest=start()
     return {boot:()=>guest.run('boot'),step(action,value,duration){
       const swap=action==='primaryCard'||action==='readonlyCard'||action==='fullCard'
       if(!swap&&action!=='power')return guest.run(action,value,duration)
       if(swap)storage.change(guest.image,action)
       else storage?.save(guest.image)
       retained=restoreNvs(bytes,guest.image.e.flash_state())
       guest.image.close()
       trace.resetClock()
       guest=start()
       cycles++
       return guest.run('boot')
     },close:()=>guest.image.close(),snapshot:()=>png(guest.image.frame,240).toString('base64')}
     function start(){
       const {fabric,controller,panel,imu,lines,touch}=circuit(undefined,pack)
       controller.observeI2C=true
       const image=new Image({b:{...b,parts:[]},bin:bytes,f:storage?.config()??{},controller,trace})
       const probe=diagnostics&&touch?new Interaction():null
       if(probe){
         touch.onContactRead=()=>probe.read(image.us)
         image.onUart=chunk=>probe.uart(chunk,image.us)
       }
       let frame
       storage?.connect(image,()=>lines.active('amp'))
       let point=null,xyz=[0,0,8192],count=0,x=0,down=false,missing=false,nacks=0,lastNack
       const transfer=controller.i2c
       controller.i2c=(addr,...args)=>{
         const result=transfer(addr,...args)
         if(!result.ack){nacks++;lastNack=addr}
         return result
       }
       function key(value){
         down=value
         image.e.gpio_set_input(0,!value)
       }
       function run(action,value,duration=50000){
         const injectedUs=image.us
         probe?.begin(action,injectedUs,frame)
         if(action==='eject'&&storage.inserted)storage.change(image,action)
         if(action==='boot')key(false)
         if(action==='down'||action==='up')key(action==='down')
         if(action==='press')key(true)
         if(action==='off'||action==='restore'){
           missing=action==='off'
           fabric.disconnect('imu',missing)
         }
         if(action==='native'||action==='logical')native=action==='native'
         if(action==='contact'){
           point=value
           touch.sample(...(native?rotate(value,320,240,1):value),native)
         }
         if(['release','native','logical'].includes(action)){point=null;touch.sample(null)}
         if(action==='axes'){
           xyz=axes(value,[1,2,3])
           x=xyz[0]
           imu.sample([6400,...xyz,0,0,0])
         }
         if(['prev','next','sample','boot'].includes(action)){
           x=action==='sample'?value:action==='prev'?-6000:action==='next'?6000:0
           xyz=[x,0,8192]
           imu.sample([6400,...xyz,0,0,0])
         }
         try{
           if(action==='press'){image.advance(50000);key(false)}
           if(!['inspectCard','exportCard'].includes(action)&&duration)image.advance(action==='boot'?800000:duration)
         }
         catch(e){
           if(nacks)throw Error(e.message+' · LAST_I2C_NACK 0x'+lastNack.toString(16))
           throw e
         }
         const [lo,hi,outputs,enable]=image.e.gpio_state()
         lines.sample(BigInt(hi>>>0)<<32n|BigInt(lo>>>0),BigInt(enable>>>0)<<32n|BigInt(outputs>>>0))
         fabric.sync()
         const diagnostic=panel.errors?'LCD_PROTOCOL':!panel.pixels?
           controller.ignored?'LCD_DESELECTED':nacks?'I2C_NACK':'NO_PIXELS':
           !panel.visible?'LCD_HIDDEN':missing?'IMU_OFFLINE':''
         let exported
         if(action==='exportCard'){
           storage.save(image)
           const data=storage.cards[storage.slot]
           try{exportCard(Buffer.from(data));exported={sha:sha(data),slot:storage.slot}}
           catch(error){exported={error:error.code==='EEXIST'?'CARD_EXISTS':'CARD_WRITE_FAILED'}}
         }
         frame=sha(panel.frame)
         return {interaction:probe?.snapshot(frame,panel.visible&&!panel.errors),id,mode,inputs,exported,session:true,point,native,xyz,cycles,retained,bsp,actions:supported,
           mediaState:storage?.state(),entries:action==='inspectCard'?storage.inspect(image):undefined,count:count++,injectedUs,us:image.us,
           uart:image.log.slice(-2000),height:240,digest:info.digest,visible:panel.visible,
           spi:image.spi,reads:image.reads,pixels:panel.pixels,errors:panel.errors,
           frame,diagnostic,down,x,nacks,lastNack,ignored:controller.ignored}
       }
       return {image,run}
     }
   }
 }))
}
