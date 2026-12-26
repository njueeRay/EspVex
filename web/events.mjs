// A line is data, never a command. Only this small set reaches the firmware.
export function parseEvent(line){
 if(typeof line!=='string'||line.length>96)return
 const m=/^(?:TILT FRAME \d{1,9} (-?\d{1,5}) [012]|EV1 IMU (-?\d{1,5})|EV1 KEY (prev|press|next)|EV1 TOUCH (\d{1,3}) (\d{1,3})|EV1 (IMU_LOST|CARD_REPLACE))$/.exec(line.trim())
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
 if(state.id==='szp.tilt'){
   if(e.type==='imu')return ['sample',e.x]
   if(e.type==='IMU_LOST')return ['off']
   if(e.type==='key')return [e.action]
 }
 if(state.id==='media.demo'&&state.touch){
   if(e.type==='touch')return [state.stage==='ready'?'press':'next',e.point]
   if(e.type==='CARD_REPLACE')return ['off']
   if(e.type==='key'&&e.action==='press')return [state.stage==='ready'?'press':'next']
 }
 throw Error('EVENT_UNSUPPORTED')
}
