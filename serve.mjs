import {routeEvent} from './web/events.mjs'
import http from 'node:http'
import fs from 'node:fs'
import {configure} from './workbench.mjs'
import {replay} from './models/transactions.mjs'
import {plugins} from './models/plugins.mjs'
import {vcd} from './sdk/analyzer.mjs'
import {read,requireThat as check} from './sdk/base.mjs'
import {wiring} from './sdk/editor.mjs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const version=fs.readFileSync('VERSION','utf8').trim()
const port=Number(process.env.ESPVEX_PORT||42881)
const demo=process.env.ESPVEX_EXAMPLE
const studio=demo==='studio'
const project=()=>!demo&&fs.existsSync('.local/active.json')?read('.local/active.json'):null
let applied=project()
const available=demo||applied||process.env.ESPVEX_MEDIA||process.env.ESPVEX_TILT||fs.existsSync('.local/images')||fs.existsSync('.local/targets.json')||fs.existsSync('.local/product/extension.mjs')
const image=demo==='edge'?(await import('./sdk/projects.mjs')).bundle(process.env.ESPVEX_EDGE):null
let lab=!studio&&available?await configure({active:applied?.current,demo,image}):null
const preferred=(entry,board)=>entry?.edge?(board||'edge.direct')+'-'+entry.key:(board||'serial.live')
const packId=process.env.ESPVEX_PACK
const boardDigest=packId?(await import('./sdk/packs.mjs')).listPacks().find(p=>p.id===packId)?.digest:null
function catalog(){
 return {attached:!!lab.state(),boardDigest,targets:lab.catalog,rev,cases:lab.cases,active:applied?.revision||0,
   initial:applied?preferred(applied.current):lab.catalog[0].id}
}
async function swap(entry,board){
 check(entry?.current,'BUILD_FIRST')
 const active=entry.current
 if(board)check(active.chip===board.chip&&active.edge===(board.driver==='gpio'),'INCOMPATIBLE')
 const candidate=await configure({active,board})
 try{
   const state=await candidate.boot(preferred(active,board?.id))
   check(state.digest===active.digest,'STALE_IMAGE')
   if(board){
     fs.mkdirSync('.local/boards',{recursive:true})
     fs.writeFileSync('.local/boards/'+board.id+'.json',JSON.stringify(board,null,2),{flag:'wx'})
   }
   lab.close()
   lab=candidate
   applied=entry
   return {...state,catalog:catalog()}
 }catch(e){candidate.close();throw e}
}
const addr='127.0.0.1:'+port
let measurements=0;let busy=false,rev=0,last=Date.now()
export const server=http.createServer(async(req,res)=>{
 const send=(data,status=200,type='application/json')=>{
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"})
  res.end(typeof data==='string'?data:JSON.stringify(data))
 }
 if(req.headers.host!==addr)return send({},403)
 if(req.method==='GET'&&req.url==='/revision'){
   try{return send({active:project()?.revision||0})}catch{return send({},503)}
 }
 last=Date.now()
 if(req.method==='GET'){
   if(req.url==='/workspace')return send({running:!!lab,board:lab?.state()?.id,pack:packId})
   if(req.url==='/packs'||req.url.startsWith('/packs/')){
     try{
       const {listPacks,selectPack}=await import('./sdk/packs.mjs')
       return send(req.url==='/packs'?{items:listPacks(),initial:process.env.ESPVEX_PACK}:selectPack(req.url.slice(7)))
     }catch{return send({error:'PACK_INVALID'},400)}
   }
   if(req.url==='/studio'||req.url==='/'&&!lab)return send(fs.readFileSync('web/studio.html','utf8').replace('{{VERSION}}',version),200,'text/html')
   if(req.url==='/events.mjs'||req.url==='/variant.mjs'||req.url==='/studio.js'||req.url==='/studio.css')return send(fs.readFileSync('web'+req.url,'utf8'),200,req.url.endsWith('css')?'text/css':'text/javascript')
   if(req.url==='/plugins'){
     try{return send(plugins().list)}catch{return send({error:'PLUGIN_INVALID'},400)}
   }
   if(req.url==='/lab')return send(fs.readFileSync('web/lab.html','utf8').replace('{{VERSION}}',version),200,'text/html')
   if(req.url==='/lab.js')return send(fs.readFileSync('web/lab.js','utf8'),200,'text/javascript')
   if(req.url==='/mixed.json')return send(read('models/mixed.json'))
   if(!lab)return send({},404)
   const page=new Map([['/',['index.html','text/html']],['/ui.js',['ui.js','text/javascript']],['/style.css',['style.css','text/css']]]).get(req.url)
   if(page)return send(fs.readFileSync('web/'+page[0],'utf8').replace('{{VERSION}}',version),200,page[1])
   if(req.url==='/catalog')return send(catalog())
   return send({},404)
 }
 if(req.method!=='POST'||!['/api','/fabric'].includes(req.url)||req.headers.origin!=='http://'+addr||req.headers['content-type']!=='application/json')return send({},403)
 if(busy)return send({error:'BUSY'},409)
 busy=true
 try{
  const chunks=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>(req.url==='/fabric'?262144:23000000))throw Error('SIZE_LIMIT');chunks.push(chunk)}
  const x=JSON.parse(Buffer.concat(chunks))
  if(req.url==='/fabric')return send(Object.hasOwn(x,'board')?(await import('./sdk/packs.mjs')).validate(x):replay(x,plugins().library))
  check(lab,'BUILD_FIRST')
  if(x.op==='attach'){
    const state=lab.state()
    return send(state?{...state,rev,png:lab.snapshot()}:{rev,empty:true})
  }
  if(x.rev!==rev)return send({error:'STALE_TAB'},409)
  if(x.op==='trace'){
    const data=lab.trace.read(x.bus,x.trigger)
    if(x.range){
      const [first,end]=x.range
      check(Number.isSafeInteger(first)&&first>=0&&Number.isSafeInteger(end)&&end>=first&&end<=data.total,'INVALID_RANGE')
      data.events=data.events.filter(e=>e.seq>=first&&e.seq<end)
    }
    return send({...data,vcd:vcd(data.events)})
  }
  if(x.op==='timing'){
   if(measurements>=30||!Array.isArray(x.times)||x.times.length!==30||!x.times.every(v=>Number.isFinite(v)&&v>=0&&v<=60000)||!lab.state()?.frame||lab.state().custom)throw Error('INVALID_TIMING')
   const sorted=[...x.times].sort((a,b)=>a-b)
   fs.mkdirSync('.local/evidence',{recursive:true})
   fs.writeFileSync('.local/evidence/menu-'+Date.now()+'.json',JSON.stringify({digest:lab.state().digest,times:x.times,pose:x.pose==='tilt'?'tilt':'flat',stages:Array.isArray(x.stages)&&x.stages.length===30&&x.stages.every(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite))?x.stages:[],p95:sorted[28],p99:sorted[29]},null,2),{flag:'wx'})
   measurements++;return send({saved:true})
  }
  const started=performance.now(),before=lab.trace,first=before.total
  let state
  if(x.op==='reload')state=await swap(project())
  else if(x.op==='board'){
    if(x.source!==undefined){
      const current=lab.state()
      check(current?.id===x.source&&!current.custom&&current.digest===applied?.current.digest,'BOARD_SOURCE_CHANGED')
    }
    state=await swap(applied,wiring(x.board))
  }
  else if(x.op==='boot'){state=await lab.boot(x.id,x.mode,x.upload)}
  else if(x.op==='event'){
    const [action,input]=routeEvent(x.line,lab.state())
    state=await lab.step(action,input,x.duration)
  }
  else if(x.op==='step')state=await lab.step(x.action,x.point)
  else if(x.op==='case'){
    if(!Number.isInteger(x.i)||!lab.cases[x.i])throw Error('BAD_CASE')
    const rows=await lab.run(x.i)
    state={...lab.state(),pass:true,rows}
  }else if(x.op==='stop'){lab.close();return send({rev:++rev})}
  else throw Error('BAD_OP')
  // Half-open sequence range survives clock resets and distinguishes equal timestamps.
  const span={first:before===lab.trace?first:0,end:lab.trace.total}
  send({...state,span,rev:++rev,png:lab.snapshot(),serverMs:performance.now()-started})
 }catch(e){send({error:e.message.slice(0,160),rev},400)}
 finally{busy=false}
})
server.requestTimeout=30000
server.on('error',error=>{
 console.error(error.code==='EADDRINUSE'?'Port busy. Set ESPVEX_PORT to a free port.':error.message)
 process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>console.log('http://'+addr+(lab?'/':'/studio')))
const idle=Math.min(3600,Number(process.env.ESPVEX_IDLE_SECONDS)||3600)
setInterval(()=>{if(!busy&&Date.now()-last>idle*1000){lab?.close();server.close()}},Math.min(60000,idle*1000)).unref()
