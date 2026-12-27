// A line is data, never a command. Only this small set reaches the firmware.
export function parseEvent(line){
 if(typeof line!=='string'||line.length>96)return
 const sample=/^EV3 (\d{1,10}) (\d{1,15}) (.+)$/.exec(line)
 if(sample){
   const body=sample[3]
   const imu=/^ACCEL (-?\d{1,5}) (-?\d{1,5}) (-?\d{1,5})$/.exec(body)
   const point=/^TOUCH (down|move) (\d{1,3}) (\d{1,3})$/.exec(body)
   const stamp={seq:+sample[1],sourceUs:+sample[2]}
   if(imu){
     const xyz=imu.slice(1).map(Number)
     if(xyz.every(v=>v>=-32768&&v<=32767))return {...stamp,type:'axes',xyz}
   }
   if(point&&+point[2]<240&&+point[3]<320)
     return {...stamp,type:'touch',phase:point[1],point:[+point[3],239-point[2]]}
   if(/^TOUCH (up|cancel)$/.test(body))return {...stamp,type:'release'}
   if(/^KEY (down|up)$/.test(body))return {...stamp,type:'key',action:body.slice(4)}
   return
 }
 const stamped=/^EV2 (\d{1,10}) (\d{1,15}) (.+)$/.exec(line)
 if(stamped){
   // EV2 source reports portrait controller coordinates, red band at the top.
   const touch=/^TOUCH (\d{1,3}) (\d{1,3})$/.exec(stamped[3])
   if(touch&&(+touch[1]>=240||+touch[2]>=320))return
   const event=touch?{type:'touch',point:[+touch[2],239-touch[1]]}:parseEvent('EV1 '+stamped[3])
   if(event)return {...event,seq:Number(stamped[1]),sourceUs:Number(stamped[2])}
   return
 }
 const m=/^(?:TILT FRAME \d{1,9} (-?\d{1,5}) [012]|EV1 IMU (-?\d{1,5})|EV1 KEY (prev|press|next|down|up)|EV1 TOUCH (\d{1,3}) (\d{1,3})|EV1 (IMU_LOST|CARD_REPLACE))$/.exec(line.trim())
 if(!m)return
 if(m[1]||m[2]){
   const x=Number(m[1]||m[2])
   if(x>=-32768&&x<=32767)return {type:'imu',x}
 }else if(m[3])return {type:'key',action:m[3]}
 else if(m[4]){
   const x=+m[4],y=+m[5]
   if(x<320&&y<240)return {type:'touch',point:[x,y]}
 }else return {type:m[6]}
}

export function routeEvent(line,state){
 const e=parseEvent(line)
 if(!e)throw Error('EVENT_FORMAT')
 if(line.startsWith('EV3 ')&&!state.session)throw Error('EVENT_UNSUPPORTED')
 if(state.session){
   if(e.type==='axes')return ['axes',e.xyz]
   if(e.type==='release')return ['release']
   if(e.type==='imu')return ['sample',e.x]
   if(e.type==='key')return [e.action]
   if(e.type==='touch')return ['contact',e.point]
   if(e.type==='IMU_LOST')return ['off']
 }
 if(state.id==='szp.tilt'){
   if(e.type==='imu')return ['sample',e.x]
   if(e.type==='IMU_LOST')return ['off']
   if(e.type==='key'&&!['down','up'].includes(e.action))return [e.action]
 }
 if(state.id==='media.demo'&&state.touch){
   if(e.type==='touch')return [state.stage==='ready'?'press':'next',e.point]
   if(e.type==='CARD_REPLACE')return ['off']
   if(e.type==='key'&&e.action==='press')return [state.stage==='ready'?'press':'next']
 }
 throw Error('EVENT_UNSUPPORTED')
}

export function inputQueue(){
 const pending=[]
 const stats={merged:0,rejected:0,skipped:0,gaps:0,cancelled:0}
 let previous
 function push(line,received){
   const event=parseEvent(line)
   if(!event){stats.rejected++;return}
   if(event.seq!==undefined){
     if(previous!==undefined){
       if(event.seq<=previous){stats.rejected++;return}
       stats.gaps+=event.seq-previous-1
     }
     previous=event.seq
   }
   if(['imu','axes'].includes(event.type)&&pending.at(-1)?.event.type===event.type){
     pending.pop()
     stats.merged++
   }
   if(pending.length>=32){stats.rejected++;throw Error('EVENT_OVERFLOW')}
   pending.push({event,line,received})
 }
 return {stats,pending,push,boundary(){previous=undefined},cancel(){stats.cancelled+=pending.length;pending.length=0}}
}

export function summary(rows){
 const times=rows.map(r=>r.displayMs-r.receivedMs).sort((a,b)=>a-b)
 const percentile=q=>times[Math.ceil(times.length*q)-1]??0
 return {p50:percentile(.5),p95:percentile(.95),max:percentile(1)}
}

// Each input stays active until the next timestamp. Bound time per request.
export function sourceDurations(lines){
 const times=lines.map(line=>parseEvent(line)?.sourceUs)
 return times.map((t,i)=>{
   const dt=i+1===times.length?50000:times[i+1]-t
   if(!Number.isSafeInteger(t)||!Number.isSafeInteger(dt)||dt<0||dt>250000)throw Error('EVENT_DURATION')
   return dt
 })
}

export function readCapture(text,identity){
 if(new TextEncoder().encode(text).length>262144)throw Error('EVENT_SIZE')
 let lines
 if(text.trimStart().startsWith('{')){
   const capture=JSON.parse(text)
   if(capture.schema!==2||!identity.board||capture.board!==identity.board||capture.firmware!==identity.firmware)
     throw Error('EVENT_IDENTITY')
   if(capture.context&&JSON.stringify(capture.context)!==JSON.stringify(identity.context))throw Error('EVENT_CONTEXT')
   if(!Array.isArray(capture.rows))throw Error('EVENT_FORMAT')
   lines=capture.rows.map(r=>r?.line)
 }else lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 if(!lines.length||lines.length>256||lines.some(line=>!parseEvent(line)))throw Error('EVENT_FORMAT')
 return lines
}

// A USB vendor/product pair is not a device identity. Only the selected
// SerialPort object can resume a live session, never another matching port.
export function waitForPort(serial,port,signal,timeout=15000){
 return new Promise(resolve=>{
   if(signal.aborted)return resolve(false)
   const finish=ok=>{
     clearTimeout(timer)
     serial.removeEventListener('connect',connect)
     signal.removeEventListener('abort',abort)
     resolve(ok)
   }
   const connect=e=>{if(e.target===port)finish(true)}
   const abort=()=>finish(false)
   const timer=setTimeout(abort,timeout)
   signal.addEventListener('abort',abort)
   serial.addEventListener('connect',connect)
 })
}
