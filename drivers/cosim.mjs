import fs from 'node:fs'
import {channel} from 'node:diagnostics_channel'
const timing=channel('espvex.execution')
import {initSync,WasmEmulator} from '../.local/runtime/pkg/esp_emu.js'
import pb from '../.local/runtime/vendor/esp_cosim_pb.js'
import {Devices} from '../models/library.mjs'
import {requireThat,sha} from '../sdk/base.mjs'
const M=pb.esp_cosim.v1.EmulatorMessage
const wasm=fs.readFileSync(new URL('../.local/runtime/pkg/esp_emu_bg.wasm',import.meta.url))
requireThat(sha(wasm)==='a254c096b60098d23ca346f16eb87f1896b5b33eb557957eb4c6d0187e47d4d5','ENGINE_MISMATCH')
import {bindC6,extendC6} from './c6-bus.mjs'
import {initSync as initSPI,WasmEmulator as SPIEngine} from '../.local/runtime/pkg/esp_emu.js?spi3'
import {bindSPI,extendSPI,spi3} from './s3-spi.mjs'
let withSPI
import {c6Devices} from './c6-devices.mjs'
const enabled=process.env.ESPVEX_C6_TX==='1'
const engine=initSync({module:enabled?extendC6(wasm):wasm})
const withTx=enabled?bindC6(engine):null
export class Image {
  constructor({b,f,bin,trace,library,controller,baseline}){
    this.board=b;this.manifest=f;this.p=b.pins
    this.devices=controller??new Devices(b,library)
    this.log='';this.spi=0;this.reads=0;this.bus=[];this.bound=false
    this.trace=trace
    requireThat(!baseline||!enabled,'BASELINE_WITH_TX')
    const native=controller?.observeSPI3
    if(native){
      requireThat(!baseline&&b.chip==='esp32s3'&&this.p.dc>=0&&this.p.dc<=48&&controller.onSPI,'SPI_BINDING')
      withSPI??=bindSPI(initSPI({module:extendSPI(wasm)}))
    }
    const e=this.e=native?new SPIEngine(b.chip):baseline?baseline.create(b.chip):new WasmEmulator(b.chip)
    if(native){
      const run=e.run_batch.bind(e)
      let batchUs
      const observe=spi3((tx,levels)=>{
        const dc=!!(levels&(1n<<BigInt(this.p.dc)))
        this.spi++
        this.trace?.record(batchUs,'spi',(dc?'DATA ':'CMD ')+tx.length+' B '+tx.subarray(0,4).toString('hex'))
        controller.onSPI(dc,tx,levels)
      })
      e.run_batch=n=>{batchUs=this.us;return withSPI(observe,run,n)}
    }
    if(enabled&&b.chip==='esp32c6'){
      const {tx,bus}=c6Devices((data,options)=>this.onParallel?.(data,options))
      this.parlio=tx
      this.mmio=bus
      const run=e.run_batch.bind(e)
      e.run_batch=n=>withTx(bus,run,n)
    }
    const input=e.gpio_set_input.bind(e)
    e.gpio_set_input=(pin,value)=>{
      trace?.record(this.us,'gpio','GPIO'+pin,!!value)
      input(pin,value)
    }
    try{
      e.load_default_rom();e.set_boot_from_rom(true)
      if(b.psramMiB)e.set_psram_size(b.psramMiB*1048576)
      if(f.media)trace?.record(0,'sd','attach '+f.media.length)
      if(f.media){
        const slot=f.transport==='sdmmc'
        if(slot)requireThat(b.chip==='esp32s3'&&this.p.sdCs===undefined,'SDMMC_BINDING')
        e.sd_attach(f.media,slot?(f.ro?'ro':''):'cs='+this.p.sdCs+(f.ro?',ro':''))
      }
      const card=b.parts.find(x=>x.driver==='sdspi')
      if(card?.detect){
        const [id,bit]=card.detect
        const cd=this.devices.byId.get(id)
        if(f.media)cd.level&=~(1<<bit)
        else cd.level|=1<<bit
      }
      if(f.ssid)e.set_wifi_config(f.ssid,'')
      e.load_firmware(bin)
      this.analog=new Set(b.analog||[])
      if(!b.parts.length&&!controller&&!this.analog.size)return
      this.attached=true
      e.cosim_attach(1000)
      const {scl,sda,clk,cs,mosi,dc}=this.p
      // Optional bus observer also routes unpopulated addresses to the fabric (NACK).
      const addresses=controller?.observeI2C?Array.from({length:112},(_,i)=>i+8):[...this.devices.byAddr.keys()]
      const claims=addresses.map(addr=>({i2c:{addr,sclPin:scl,sdaPin:sda}}))
      for(const pin of this.analog){
        requireThat(Number.isInteger(pin)&&pin>=0&&pin<64,'ADC_PIN')
        claims.push({analog:{pin}})
      }
      if(this.devices.panel&&!native){
        requireThat([cs,clk,mosi,dc].every(Number.isInteger),'UNSUPPORTED_PANEL_TRANSPORT')
        const watchPins=2**dc+(controller?.watchMask??0)
        claims.push({spi:{csPin:cs,clkPin:clk,mosiPin:mosi}},{gpio:{watchPins}})
      }
      const {bclk,ws,dout,din}=this.p
      if(bclk!==undefined)claims.push({i2s:{bclkPin:bclk,wsPin:ws,doutPin:dout,dinPin:din}})
      if(bclk!==undefined)this.audio={length:0};this.formats=[];this.spans=[]
      this.send({register:{name:'board',protoVersion:1,claims}})
      this.pump()
      requireThat(this.bound,'REGISTER_FAILED')
    }catch(err){this.close();throw err}
  }
  send(msg){this.e.cosim_push_inbound('board',M.encode(msg).finish())}
  driveAnalog(pin,millivolts){
    requireThat(this.bound&&this.analog.has(pin),'ADC_UNBOUND')
    requireThat(Number.isInteger(millivolts)&&millivolts>=0&&millivolts<=3300,'ADC_VOLTAGE')
    this.send({analogDrive:{pin,millivolts}})
    this.trace?.record(this.us,'adc','GPIO'+pin+' '+millivolts+' mV')
  }
  get us(){return Number(this.e.emulated_us())}
  get frame(){
    const d=this.devices.panel
    requireThat(d,'UNSUPPORTED')
    return d.visible?d.frame:Buffer.alloc(d.frame.length)
  }
  pump(){
    this.e.cosim_service()
    for(;;){
      const raw=this.e.cosim_take_outbound()
      if(!raw?.length)return
      const msg=M.decode(raw.subarray(2+raw[0]+256*raw[1]))
      if(msg.registerAck){
        requireThat(msg.registerAck.accepted,msg.registerAck.rejectReason)
        this.bound=true
      }
      if(msg.i2sFormat){
        this.formats.push(msg.i2sFormat)
        if(msg.i2sFormat.receive)this.feed=true
      }
      if(msg.i2sOut){
        this.audio.length++
        this.trace?.record(this.us,'i2s','TX '+msg.i2sOut.pcm.length)
        if(!this.audioGate||this.audioGate())this.onAudio?.(msg.i2sOut.pcm)
      }
      const r=msg.busRequest
      if(!r)continue
      const correlationId=r.correlationId
      if(r.i2c){
        const {addr,write,readLen}=r.i2c
        const ans=this.devices.i2c(addr,write,readLen)
        this.trace?.record(this.us,'i2c','0x'+addr.toString(16)+' W '+Buffer.from(write).toString('hex').slice(0,16)+' R '+Buffer.from(ans.data||[]).toString('hex').slice(0,16)+(ans.ack?' ACK':' NACK'))
        if(readLen)this.reads++
        if(this.bus.length<40)this.bus.push([this.us,addr,...write,'=',...ans.data||[]])
        this.send({busReply:{correlationId,op:1,...ans}})
      }
      if(r.spi){
        const s=r.spi
        if(this.spans.length<40)this.spans.push([s.csKeepActive,s.tx.length,...s.tx.slice(0,5)])
        const dc=!!(BigInt(s.pinLevels.toString())&(1n<<BigInt(this.p.dc)))
        this.trace?.record(this.us,'spi',(dc?'DATA ':'CMD ')+s.tx.length+' B '+Buffer.from(s.tx.slice(0,4)).toString('hex'))
        if(this.devices.onSPI)this.devices.onSPI(dc,s.tx,BigInt(s.pinLevels.toString()))
        else if(this.manifest.schema===1)this.devices.panel.spi(dc,s.tx)
        else this.devices.panel.transfer(dc,s.tx,s.csKeepActive)
        this.spi++
        if(s.rxLen)this.send({busReply:{correlationId,op:2,ack:true,data:new Uint8Array(s.rxLen)}})
      }
    }
  }
  until(done,limit=5000000,wallMs=45000){
    const deadline=this.us+limit,t=performance.now()
    const cpu=timing.hasSubscribers?process.cpuUsage():null
    let batches=0,samples=0,engineMs=0,bridgeMs=0
    while(!done()){
      const now=this.us
      requireThat(now<=deadline && performance.now()-t<wallMs,'TIMEOUT')
      requireThat(!this.e.faulted()&&!this.e.needs_restart(),'GUEST_FAULT')
      if(this.feed&&this.manifest.pcm&&(!this.next||now>=this.next)){
        const source=this.manifest.pcm
        this.seq??=0
        const pcm=source.block(this.seq)
        this.seq++
        this.trace?.record(now,'i2s','RX '+pcm.length)
        this.send({i2sIn:{pcm}})
        this.next=(this.next||now)+source.periodUs
      }
      const sample=cpu&&((batches++&63)===0)
      const start=sample?performance.now():0
      const o=this.e.run_batch(12000)
      const end=sample?performance.now():0
      if(o)this.trace?.record(this.us,'uart',o)
      if(o){this.log=(this.log+o).slice(-65536);this.onUart?.(o)}
      if(this.attached)this.pump()
      if(sample){
        samples++
        engineMs+=end-start
        bridgeMs+=performance.now()-end
      }
    }
    if(cpu){
      const {user,system}=process.cpuUsage(cpu)
      timing.publish({chip:this.board.chip,guestUs:this.us-(deadline-limit),batches,samples,engineMs,bridgeMs,
        wallMs:performance.now()-t,cpuMs:(user+system)/1000})
    }
  }
  advance(us){
    requireThat(Number.isSafeInteger(us)&&us>=0&&us<=5000000,'INVALID_TIME')
    const to=this.us+us
    this.until(()=>this.us>=to,us+100000)
  }
  boot(){
    for(const k of this.manifest.pullups||[])if(k in this.p)this.e.gpio_set_input(this.p[k],true)
    this.until(()=>this.log.includes(this.manifest.ready),5000000)
  }
  close(){this.mmio?.close();this.e?.free();this.e=null}
}
