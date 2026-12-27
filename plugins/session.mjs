import {Image} from '../drivers/cosim.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'
import {inspect,assemble} from '../sdk/firmware.mjs'
import {verifyBsp,pins} from '../sdk/bsp.mjs'
import {selectPack} from '../sdk/packs.mjs'
import {circuit} from './szp.mjs'
import {png} from '../models/png.mjs'

const id='szp.session'
const actions=['tick','down','up','press','prev','next','sample','contact','release','off','restore']

// No UART protocol. Only the guest writes pixels, reads GPIO and polls sensors.
export function register(work,dir,pack=selectPack(process.env.ESPVEX_PACK||'szp-s3')){
 const bin=assemble(dir),fw=inspect(bin)
 check(pack.board.adapter==='szp'&&fw.chip==='esp32s3','PACK_IMAGE')
 const bsp=verifyBsp(pack,bin.subarray(fw.appOffset,fw.appEnd))
 const {sda,scl,dc,mosi,clk,bl}=pins(pack)
 const meta={id,chip:fw.chip,board:pack.board.id,project:fw.project,label:pack.board.title.split(' · ')[0],
   adapter:'session',title:fw.project,pins:{sda,scl,dc,mosi,clk,bl,boot:0},services:[]}
 work.add(meta,bin,({trace,mode,upload})=>({
   abi:1,capabilities:['session'],
   validate(){check(mode==='normal'&&!upload,'SESSION_IMAGE')},
   create(b,info,bytes){
     const {fabric,controller,panel,imu,lines,touch}=circuit(undefined,pack)
     controller.observeI2C=true
     const image=new Image({b:{...b,parts:[]},bin:bytes,f:{},controller,trace})
     let count=0,x=0,down=false,missing=false,nacks=0,lastNack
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
     function run(action,value){
       const injectedUs=image.us
       if(action==='boot')key(false)
       if(action==='down'||action==='up')key(action==='down')
       if(action==='press')key(true)
       if(action==='off'||action==='restore'){
         missing=action==='off'
         fabric.disconnect('imu',missing)
       }
       if(action==='contact')touch.sample(...value)
       if(action==='release')touch.sample(null)
       if(['prev','next','sample','boot'].includes(action)){
         x=action==='sample'?value:action==='prev'?-6000:action==='next'?6000:0
         imu.sample([6400,x,0,8192,0,0,0])
       }
       try{
         if(action==='press'){image.advance(50000);key(false)}
         image.advance(action==='boot'?800000:50000)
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
       return {id,mode,session:true,bsp,actions,count:count++,injectedUs,us:image.us,
         uart:image.log.slice(-2000),height:240,digest:info.digest,visible:panel.visible,
         spi:image.spi,reads:image.reads,pixels:panel.pixels,errors:panel.errors,
         frame:sha(panel.frame),diagnostic,down,x,nacks,lastNack,ignored:controller.ignored}
     }
     return {boot:()=>run('boot'),step:run,close:()=>image.close(),
       snapshot:()=>png(image.frame,240).toString('base64')}
   }
 }))
}
