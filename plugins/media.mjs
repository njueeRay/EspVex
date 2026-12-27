import {pins as binding} from '../sdk/bsp.mjs'
import {selectPack} from '../sdk/packs.mjs'
import {circuit} from './szp.mjs'
import {Image} from '../drivers/cosim.mjs'
import {seed,marker,files} from '../models/fat.mjs'
import {png} from '../models/png.mjs'
import {assemble} from '../sdk/firmware.mjs'
import {sha,requireThat as check} from '../sdk/base.mjs'

// Synthetic rig: SZP display plus independent virtual audio and SDMMC wires.
const synthetic={sda:1,scl:2,dc:39,mosi:40,clk:41,bl:42,bclk:4,ws:5,dout:6,din:7,sdclk:14,cmd:15,d0:16}
const id='media.demo'
function wiring(pack){
 if(!pack)return synthetic
 return binding(pack)
}
export function open(bin,media,ro=false,trace,pack,x=0){
 const pins=wiring(pack)
 const devices=pack?circuit(undefined,pack):circuit()
 if(pack)devices.imu.sample([6400,x,0,8192,0,0,0])
 const image=new Image({b:{chip:'esp32s3',pins,parts:[]},bin,controller:devices.controller,
   trace,f:{transport:'sdmmc',media,ro,pcm:marker()}})
 if(pack)image.audioGate=()=>devices.lines.active('amp')
 return {...devices,image}
}

export function register(work,build){
 const pack=process.env.ESPVEX_PACK?selectPack(process.env.ESPVEX_PACK):null
 const meta={id,board:pack?.board.id||'media',chip:'esp32s3',project:pack?.board.media.project||'media_probe',adapter:'media',pins:wiring(pack),
   label:pack?pack.board.title:'S3 · 虚拟多媒体实验板',title:'SPI DMA · I²S · WAV',services:[]}
 work.add(meta,assemble(build),({trace,mode,upload})=>({
   abi:1,capabilities:['media'],
   validate(b,info){check(mode==='normal'&&!upload&&(!info||info.project===meta.project),'MEDIA_IMAGE')},
   create(b,fw,bin){
     let s,stage,card,output,touch
     function close(){s?.close();s=null}
     function start(media){
       close()
       trace.resetClock()
       const rig=open(bin,media,false,trace,pack)
       s=rig.image
       touch=pack?rig.touch:null
       output=[]
       s.onAudio=bytes=>output.push(Buffer.from(bytes))
       s.until(()=>s.log.includes('MEDIA DISPLAY'))
     }
     function view(injectedUs){
       return {id,mode,injectedUs,digest:fw.digest,us:s.us,uart:s.log.slice(-1800),height:240,
         spi:s.spi,reads:s.reads,visible:s.devices.panel.visible,frame:sha(s.frame),stage,touch:!!touch,
         actions:stage==='ready'?['press','off']:['next','prev']}
     }
     function boot(){card=null;start(seed());stage='ready';return view()}
     function step(action,point=[160,120]){
       if(action==='prev')return boot()
       if(action==='next')start(card)
       const injectedUs=s.us
       if(action==='next'){
         touch?.sample(...point)
         s.until(()=>s.log.includes('MEDIA PLAYED'))
         check(Buffer.concat(output).includes(files(card)['TAKE    WAV'].subarray(44)),'PLAYBACK')
         stage='played'
       }else{
         touch?.sample(...point)
         if(action==='off'){
           s.until(()=>s.log.includes('MEDIA RECORDING'))
           s.e.sd_eject()
           s.until(()=>s.log.includes('MEDIA REMOUNT'))
           s.e.sd_attach(seed(),'')
         }
         s.until(()=>s.log.includes('MEDIA SAVED'))
         card=Buffer.from(s.e.sd_image())
         check(files(card)['TAKE    WAV']?.length===5164,'WAV')
         stage=action==='off'?'recovered':'saved'
       }
       return view(injectedUs)
     }
     return {boot,step,close,snapshot:()=>png(s.frame,240).toString('base64')}
   }
 }))
}
