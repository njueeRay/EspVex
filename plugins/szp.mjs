import {selectPack} from '../sdk/packs.mjs'
import {Image} from '../drivers/cosim.mjs'
import {Fabric} from '../models/fabric.mjs'
import {png} from '../models/png.mjs'
import {assemble} from '../sdk/firmware.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'

import {pins as binding} from '../sdk/bsp.mjs'
function display(pack){
 const {sda,scl,dc,mosi,clk,bl}=binding(pack)
 return {sda,scl,dc,mosi,clk,bl}
}
const id='szp.tilt'
export function circuit(wires,pack=selectPack('szp-s3')){
 const pins=display(pack)
 wires??=pins
 check(Object.keys(wires).length===Object.keys(pins).length&&Object.keys(pins).every(k=>wires[k]===pins[k]),'SZP_WIRING')
 // Translate the original ABI 1 control tuple once, before connecting the fabric.
 const legacy=pack.board.control
 const fabric=new Fabric(legacy?{...pack.spec,lines:{
   select:{expander:legacy.cs[0],bit:legacy.cs[1],activeLow:true},
   backlight:{gpio:legacy.bl,activeLow:legacy.activeLow}
 }}:pack.spec)
 const controller=fabric.controller('ctrl','lcd',0)
 const {panel,byId}=controller
 const io=byId.get('io'),imu=byId.get('imu')
 controller.observeSPI3=true
 const {lines}=fabric
 return {fabric,controller,panel,imu,io,lines,touch:byId.get('touch')}
}

export function register(work,build,samples=[],pack=selectPack(process.env.ESPVEX_PACK||'szp-s3')){
 const meta={id,board:pack.board.id,chip:'esp32s3',project:'tilt_panel',adapter:'tilt',pins:display(pack),
   label:pack.board.title,title:'QMI8658 · ST7789',services:[]}
 work.add(meta,assemble(build),({trace,mode,upload})=>({
   abi:1,capabilities:['tilt'],
   validate(b,info){
     check(mode==='normal'&&!upload&&(!info||info.project===meta.project),'TILT_IMAGE')
   },
   create(b,fw,bin){
     const {fabric,controller,panel,imu,lines}=circuit(b.pins,pack)
     // The controller and the external chip select are independent.
     const image=new Image({b:{...b,parts:[]},f:{},bin,controller,trace})
     let index=0
     function step(action,input){
       const x=action==='sample'?input:samples[index]??({prev:-6000,press:0,next:6000,off:0})[action]
       check(Number.isInteger(x)&&x>=-32768&&x<=32767,'SAMPLE')
       const injectedUs=image.us
       imu.sample([6400,x,0,8192,0,0,0])
       const failed=action==='off'
       fabric.disconnect('imu',failed)
       const marker='TILT '+(failed?'RETRY ':'FRAME ')+index+' '
       image.until(()=>image.log.includes(marker)&&image.log.slice(image.log.indexOf(marker)).includes('\n'))
       const line=image.log.split(marker)[1].split('\n')[0].trim()
       const [lo,hi,outputs,enable]=image.e.gpio_state()
       lines.sample(BigInt(hi>>>0)<<32n|BigInt(lo>>>0),BigInt(enable>>>0)<<32n|BigInt(outputs>>>0))
       fabric.sync()
       index++
       return {id,mode,injectedUs,digest:fw.digest,us:image.us,uart:image.log.slice(-2000),height:240,
         spi:image.spi,reads:image.reads,visible:panel.visible,frame:sha(panel.frame),pixels:panel.pixels,
         errors:panel.errors,ignored:controller.ignored,selected:lines.active('select'),line,actions:index<30?['prev','press','next','off','sample']:[]}
     }
     return {boot:()=>step('press'),step,close:()=>image.close(),snapshot:()=>png(image.frame,240).toString('base64')}
   }
 }))
}
