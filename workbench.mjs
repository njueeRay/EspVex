import {Platform,inspect} from './sdk/index.mjs'
import {Analyzer} from './sdk/analyzer.mjs'
import {read,sha,requireThat as check} from './sdk/base.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

export class Workbench{
 #targets=new Map()
 #session
 #tests=[]
 #state
 trace=new Analyzer()
 get catalog(){return [...this.#targets.values()].map(t=>t.meta)}
 get cases(){return this.#tests.map(t=>t.title)}
 add(meta,bin,driver){
   check(!this.#targets.has(meta.id),'DUPLICATE_TARGET')
   const info=inspect(bin)
   check(info.chip===meta.chip&&info.project===meta.project,'TARGET')
   this.#targets.set(meta.id,{meta:{...meta,digest:info.digest},bin,driver})
 }
 test(title,run){this.#tests.push({title,run})}
 async run(i){check(Number.isInteger(i)&&this.#tests[i],'CASE');return this.#tests[i].run()}
 async boot(id,mode='normal',upload=null){
   const target=this.#targets.get(id)
   check(target,'UNKNOWN_TARGET')
   const trace=new Analyzer()
   const {meta,driver}=target
   const bin=upload?Buffer.from(upload.data,'base64'):target.bin
   const fw=inspect(bin)
   if(upload&&!upload.auto)check(upload.digest===fw.digest,'DIGEST')
   const platform=new Platform().use('device',driver({mode,upload,trace})).add({
     abi:1,id,driver:'device',chip:meta.chip,pins:meta.pins,capabilities:meta.capabilities||[meta.adapter]})
   const session=await platform.open(id,{...fw,bin})
   this.close()
   this.#session=session
   this.trace=trace
   return this.#state=session.initial
 }
 async step(a,input,duration){
   check(this.#session&&this.#state.actions.includes(a),'UNSUPPORTED_ACTION')
   if(duration!==undefined)check(this.#state.session&&Number.isSafeInteger(duration)&&duration>=0&&duration<=250000,'EVENT_DURATION')
   if(a==='sample')check((this.#state.id==='szp.tilt'||this.#state.session)&&Number.isInteger(input)&&input>=-32768&&input<=32767,'SAMPLE')
   else if(a==='axes')check(this.#state.session&&Array.isArray(input)&&input.length===3&&input.every(v=>Number.isInteger(v)&&v>=-32768&&v<=32767),'IMU_AXES')
   else if(input!==undefined||a==='contact')check((this.#state.touch||this.#state.session&&a==='contact')&&Array.isArray(input)&&input.length===2&&
     input.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[320,240][i]),'TOUCH_POINT')
   return this.#state=await this.#session.step(a,input,duration)
 }
 state(){return this.#state}
 snapshot(){return this.#session?.snapshot()}
 close(){this.#session?.close();this.#session=null;this.#state=null}
}

export async function configure(options={}){
 const work=new Workbench()
 if(process.env.ESPVEX_SESSION){
   const {register}=await import('./plugins/session.mjs')
   const {sessionOptions}=await import('./tools/session-inputs.mjs')
   register(work,process.env.ESPVEX_SESSION,undefined,sessionOptions(process.env))
 }
 if(process.env.ESPVEX_MEDIA){
   const {register}=await import('./plugins/media.mjs')
   register(work,process.env.ESPVEX_MEDIA)
 }
 if(process.env.ESPVEX_TILT){
   const {register}=await import('./plugins/szp.mjs')
   register(work,process.env.ESPVEX_TILT)
 }
 const demo=options.demo
 if(demo&&demo!=='edge')return work
 const active=options.active??(!demo&&fs.existsSync('.local/active.json')?read('.local/active.json').current:null)
 const localBoards=!demo&&fs.existsSync('.local/boards')?fs.readdirSync('.local/boards').filter(n=>n.endsWith('.json')).map(n=>read('.local/boards/'+n)):[]
 const extra=options.board?[...localBoards,options.board]:localBoards
 if(!demo&&fs.existsSync('.local/product/extension.mjs')){
   const {register}=await import('./.local/product/extension.mjs')
   register(work)
 }
 const images=demo?null:'.local/images/'
 if(!demo&&(fs.existsSync('.local/targets.json')||active&&!active.edge)){
   const {serial}=await import('./drivers/serial.mjs')
   const targets=fs.existsSync('.local/targets.json')?read('.local/targets.json'):[]
   if(active&&!active.edge){
     const base={id:'serial.live',chip:active.chip,project:active.project,image:active.key,ready:active.ready,label:'UART · '+active.chip,title:active.project,pins:{button:4}}
     targets.unshift(base,...extra.filter(b=>b.driver==='serial'&&b.chip===active.chip).map(b=>({...base,id:b.id,label:b.id,pins:b.pins})))
   }
   for(const spec of targets){
     check(/^[a-z][a-z0-9-]{0,22}$/.test(spec.image),'IMAGE_NAME')
     const meta={...spec,board:spec.id,adapter:'uart',services:[]}
     const bin=fs.readFileSync(images+spec.image+'.bin')
     check(read(images+spec.image+'.json').digest===sha(bin),'DIGEST')
     if(active?.key===spec.image)check(sha(bin)===active.digest,'ACTIVE_DIGEST')
     work.add(meta,bin,opts=>serial(meta,opts))
   }
 }
 if(demo||fs.existsSync(images)){
   const {gpio}=await import('./drivers/gpio.mjs')
   const boards=fs.readdirSync('boards').filter(x=>x.endsWith('.json')).sort().map(n=>read('boards/'+n))
   for(const board of [...boards,...extra.filter(b=>b.driver==='gpio')]){
     for(const file of demo?['example.json']:fs.readdirSync(images).filter(n=>n.endsWith('.json')).sort()){
       if(file.startsWith('fw-')&&file!==active?.key+'.json'&&file!==options.replayKey+'.json')continue
       const fw=demo?options.image.manifest:read(images+file)
       if(fw.project!=='edge_probe'||fw.chip!==board.chip)continue
       const bin=demo?options.image.bin:fs.readFileSync(images+file.slice(0,-5)+'.bin')
       check(sha(bin)===fw.digest,'DIGEST')
       if(file===active?.key+'.json')check(fw.digest===active.digest,'ACTIVE_DIGEST')
       const id=board.id+'-'+file.slice(0,-5)
       const meta={...board,id,board:board.id,label:'C3 · '+board.id,title:fw.project+' '+fw.version,project:fw.project,services:[],adapter:'gpio'}
       work.add(meta,bin,({mode,trace,upload})=>{
         check(mode==='normal','MODE')
         const d=gpio(trace)
         return {...d,create(b,info,bytes){
           const dev=d.create(b,info,bytes)
           function view(s,last){
             return {...s,id,mode,custom:!!upload,boardSha:sha(JSON.stringify(board)),digest:info.digest,
               count:s.sum,actions:['a','b','off'].filter(k=>k!==last),reads:0,spi:0}
           }
           return {boot:()=>view(dev.boot(),'off'),step:a=>view(dev.step(a),a),close:dev.close}
         }}
       })
       if(['1.0.1','1.0.2'].includes(fw.version))work.test(id,async()=>{
         const rows=[await work.boot(id)]
         for(const action of ['a','off','b','off'])rows.push(await work.step(action))
         const k=Number(fw.version.at(-1)),first=board.pins.a===4?1:2
         assert.deepEqual(rows.map(r=>r.sum),[0,first*k,first*k,3*k,3*k])
         assert(rows.every(r=>r.enabled&&r.output===r.sum%2))
         return rows
       })
     }
   }
 }
 check(work.catalog.length,'Build and import a local image first. See README.')
 return work
}
