import {Image} from '../drivers/cosim.mjs'
import {Fabric} from '../models/fabric.mjs'
import {png} from '../models/png.mjs'
import {assemble} from '../sdk/firmware.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'

const pins={sda:1,scl:2,dc:39,mosi:40,clk:41,bl:42}
const id='szp.tilt'
export function circuit(wires=pins){
 check(Object.keys(wires).length===Object.keys(pins).length&&Object.keys(pins).every(k=>wires[k]===pins[k]),'SZP_WIRING')
 const fabric=new Fabric({buses:[{id:'ctrl',type:'i2c'},{id:'lcd',type:'spi'}],parts:[
   {id:'io',driver:'pca9557',bus:'ctrl',addr:25},
   {id:'imu',driver:'qmi8658a',bus:'ctrl',addr:106},
   {id:'panel',driver:'dcs565',bus:'lcd',cs:0,width:320,height:240,reset:true,backlight:true}
 ]})
 const controller=fabric.controller('ctrl','lcd',0)
 const {panel,byId}=controller
 const io=byId.get('io'),imu=byId.get('imu')
 controller.observeSPI3=true
 controller.ignored=0
 controller.onSPI=(dc,bytes,levels)=>{
   if(io.pins()&1){controller.ignored++;return}
   panel.control(true,!!(levels&(1n<<BigInt(pins.bl))))
   // CS is latched by the expander across multiple SPI transactions.
   panel.spi(dc,bytes)
 }
 return {fabric,controller,panel,imu,io}
}

export function register(work,build,samples=[]){
 const meta={id,board:'szp',chip:'esp32s3',project:'tilt_panel',adapter:'tilt',pins:{...pins},
   label:'立创实战派 S3',title:'QMI8658 · ST7789',services:[]}
 work.add(meta,assemble(build),({trace,mode,upload})=>({
   abi:1,capabilities:['tilt'],
   validate(b,info){
     check(mode==='normal'&&!upload&&(!info||info.project===meta.project),'TILT_IMAGE')
   },
   create(b,fw,bin){
     const {fabric,controller,panel,imu,io}=circuit(b.pins)
     // The controller and the external chip select are independent.
     const image=new Image({b:{...b,parts:[]},f:{},bin,controller,trace})
     let index=0
     function step(action){
       const x=samples[index]??({prev:-6000,press:0,next:6000,off:0})[action]
       check(Number.isInteger(x)&&x>=-32768&&x<=32767,'SAMPLE')
       imu.sample([6400,x,0,8192,0,0,0])
       const failed=action==='off'
       fabric.disconnect('imu',failed)
       const marker='TILT '+(failed?'RETRY ':'FRAME ')+index+' '
       image.until(()=>image.log.includes(marker)&&image.log.slice(image.log.indexOf(marker)).includes('\n'))
       const line=image.log.split(marker)[1].split('\n')[0].trim()
       const [,hi,,enable]=image.e.gpio_state()
       panel.control(true,!!(hi&enable&(1<<(pins.bl-32))))
       index++
       return {id,mode,digest:fw.digest,us:image.us,uart:image.log.slice(-2000),height:240,
         spi:image.spi,reads:image.reads,visible:panel.visible,frame:sha(panel.frame),pixels:panel.pixels,
         errors:panel.errors,ignored:controller.ignored,selected:!(io.pins()&1),line,actions:index<30?['prev','press','next','off']:[]}
     }
     return {boot:()=>step('press'),step,close:()=>image.close(),snapshot:()=>png(image.frame,240).toString('base64')}
   }
 }))
}
