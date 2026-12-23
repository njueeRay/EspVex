import http from 'node:http'
import fs from 'node:fs'
import {configure} from './workbench.mjs'
import {vcd} from './sdk/analyzer.mjs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const lab=await configure(),cases=lab.cases,port=Number(process.env.ESPVEX_PORT||42871)
const addr='127.0.0.1:'+port
let measurements=0;let busy=false,rev=0,last=Date.now()
const server=http.createServer(async(req,res)=>{
 const send=(data,status=200,type='application/json')=>{
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"})
  res.end(typeof data==='string'?data:JSON.stringify(data))
 }
 if(req.headers.host!==addr)return send({},403)
 last=Date.now()
 if(req.method==='GET'){
   const page=new Map([['/',['index.html','text/html']],['/ui.js',['ui.js','text/javascript']],['/style.css',['style.css','text/css']]]).get(req.url)
   if(page)return send(fs.readFileSync('web/'+page[0],'utf8'),200,page[1])
   if(req.url==='/catalog')return send({targets:lab.catalog,rev,cases})
   return send({},404)
 }
 if(req.method!=='POST'||req.url!=='/api'||req.headers.origin!=='http://'+addr||req.headers['content-type']!=='application/json')return send({},403)
 if(busy)return send({error:'BUSY'},409)
 busy=true
 try{
  const chunks=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>23000000)throw Error('SIZE_LIMIT');chunks.push(chunk)}
  const x=JSON.parse(Buffer.concat(chunks))
  if(x.rev!==rev)return send({error:'STALE_TAB'},409)
  if(x.op==='trace'){
    const data=lab.trace.read(x.bus,x.trigger)
    return send({...data,vcd:vcd(data.events)})
  }
  if(x.op==='timing'){
   if(measurements>=30||!Array.isArray(x.times)||x.times.length!==30||!x.times.every(v=>Number.isFinite(v)&&v>=0&&v<=60000)||!lab.state()?.frame||lab.state().custom)throw Error('INVALID_TIMING')
   const sorted=[...x.times].sort((a,b)=>a-b)
   fs.mkdirSync('.local/evidence',{recursive:true})
   fs.writeFileSync('.local/evidence/menu-'+Date.now()+'.json',JSON.stringify({digest:lab.state().digest,times:x.times,pose:x.pose==='tilt'?'tilt':'flat',stages:Array.isArray(x.stages)&&x.stages.length===30&&x.stages.every(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite))?x.stages:[],p95:sorted[28],p99:sorted[29]},null,2),{flag:'wx'})
   measurements++;return send({saved:true})
  }
  const started=performance.now();let state
  if(x.op==='boot'){state=await lab.boot(x.id,x.mode,x.upload)}
  else if(x.op==='step')state=await lab.step(x.action)
  else if(x.op==='case'){
    if(!Number.isInteger(x.i)||!cases[x.i])throw Error('BAD_CASE')
    const rows=await lab.run(x.i)
    state={...lab.state(),pass:true,rows}
  }else if(x.op==='stop'){lab.close();return send({rev:++rev})}
  else throw Error('BAD_OP')
  send({...state,rev:++rev,png:lab.snapshot(),serverMs:performance.now()-started})
 }catch(e){send({error:e.message.slice(0,160),rev},400)}
 finally{busy=false}
})
server.requestTimeout=30000
server.listen(port,'127.0.0.1',()=>console.log('http://'+addr))
setInterval(()=>{if(!busy&&Date.now()-last>3600000){lab.close();server.close()}},60000).unref()
