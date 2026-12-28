import {sourceDurations,parseEvent,inputQueue,summary,readCapture,waitForPort} from './events.mjs'
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
const catalog=await fetch('/catalog').then(r=>r.json())
const initial=catalog.rev
let targets,cases,names,boards,labels,active,preferred
let streaming=false
let rev=initial,busy=false,s,upload,history=false,trace=[],results=[],lastView='flat',touchSpan
const status=text=>$('busy').textContent=text
const target=()=>targets.find(t=>t.id===$('fw').value)
function select(id){
 const b=targets.find(t=>t.id===id).board
 $('board').value=b;$('fw').replaceChildren(...targets.filter(t=>t.board===b).map(t=>new Option(names[t.id],t.id)))
 $('fw').value=id
}
function refresh(data){
 targets=data.targets;labels=cases=data.cases;active=data.active;preferred=data.initial
 names=Object.fromEntries(targets.map(t=>[t.id,t.title+' · '+t.digest.slice(0,7)]))
 boards=Object.fromEntries(targets.map(t=>[t.board,t.label]))
 $('board').replaceChildren()
 for(const b of new Set(targets.map(t=>t.board)))$('board').add(new Option(boards[b],b))
 select(preferred)
 $('results').replaceChildren()
 cases.forEach((c,i)=>{
   const b=document.createElement('button');b.id='case'+i;b.title=c;b.textContent=caseName(i)+'　▷';b.onclick=()=>tests([i]);$('results').append(b)
 })
}
function caseName(i){return targets.find(t=>t.id===labels[i])?.label||labels[i]}
function editable(){
 const t=target()
 return active&&s&&!s.custom&&s.id===t.id&&['gpio','uart'].includes(t.adapter)&&s.digest===targets.find(v=>v.id===preferred)?.digest
}
function lock(value){
 $('orientation').disabled=value||streaming
 busy=value
 for(const el of all('nav button,nav select,[data-a],article button,article select,#bench,#timing'))el.disabled=value
 for(const el of all('[data-a]'))el.disabled=value||streaming||!s?.actions.includes(el.dataset.a)
 $('mode').disabled=$('apply').disabled=value||!target()?.services.includes('media')
 $('save').disabled=value||!s
 $('edit').disabled=value||!editable()
 $('edit').title=editable()?'从 '+target().board+' 派生新板型':'需要当前工程的 GPIO 或串口固件'
 $('run').disabled=value||!cases.length
 $('locate').disabled=value||!touchSpan
 const detached=s?.custom&&!upload
 $('restart').disabled=value||!!detached
 if(detached)$('apply').disabled=true
 $('restart').title=detached?'当前页没有镜像文件，请重新导入':'重新启动当前固件'
 if(s?.custom)$('runMode').textContent=detached?'自定义固件 · 冷启动需重新导入':'自定义固件'
}
function terminal(){
 $('uart').textContent=history?trace.map(x=>x.us+' μs    '+x.action+'    '+(x.frame?.slice(0,16)||x.count)).join('\n'):s?.uart||''
 $('uart').scrollTop=$('uart').scrollHeight
 $('history').textContent=history?'串口输出':'操作轨迹'
}
function render(x,nav=false){
 const changed=s?.id!==x.id; s=x;if(changed||target()?.id!==s.id)select(s.id);$('builtin').hidden=!s.custom
 if(nav&&s.png&&!changed){
   $('lcd').src='data:image/png;base64,'+s.png
   const values=$('metrics').querySelectorAll('strong')
   values[0].textContent=(s.us/1000).toFixed(1);values[1].textContent=s.spi
   values[2].textContent=s.reads;values[3].textContent=s.blocks??'—'
   terminal();status(s.rec?'录音中':'就绪');return
 }
 const t=target()
 $('fw').selectedOptions[0].textContent=s.custom?'自定义 · '+s.digest.slice(0,7):names[t.id]
 $('runMode').textContent=s.session?'持续会话':s.custom?'自定义固件':'固件运行'
 $('faultReason').textContent=s.session?'通过输入和介质控件模拟异常':t.services.includes('media')?'':'当前目标未提供媒体故障服务'
 if(changed)view('flat')
 $('events').hidden=!(s.id==='szp.tilt'||s.touch||s.session)
 $('sourcePanel').hidden=$('events').hidden
 $('unit').classList.toggle('landscape',s.height===240)
 for(const id of ['upload','edit','reload'])$(id).hidden=!!s.session
 $('follow').parentElement.hidden=!!s.session
 $('bench').hidden=s.height===240
 $('timing').hidden=!t.services.includes('menuFrame')
 for(const tab of all('[data-tab]'))if(tab.dataset.tab!=='inspect')tab.hidden=!!s.session
 if(s.session&&changed)document.querySelector('[data-tab=inspect]').click()
 $('sessionTools').hidden=!s.session
 $('storageTools').hidden=!s.mediaState
 $('framePng').hidden=!s.png
 $('orientation').hidden=!s.actions.includes('native')
 $('clockChoice').hidden=!s.session
 $('preset').hidden=!s.session
 $('exportCard').hidden=!s.actions.includes('exportCard')
 if(s.exported)$('exportStatus').textContent=s.exported.error?'导出失败 · '+s.exported.error:'已保存 '+s.exported.slot+' · '+s.exported.sha.slice(0,12)
 if(s.mediaState){
   const {slot,readonly,inserted,rx,tx}=s.mediaState
   $('storageStats').textContent=(inserted?readonly?'原卡只读':slot==='primary'?'原卡':'满卡':'已拔出')+
     ' · I²S 输入 '+rx+' B · 功放输出 '+tx+' B'
   if(s.entries!==undefined)$('directory').textContent=s.entries===null?'目录布局不支持或尚未同步':
     '采样 '+slot+' · '+Math.round(s.us/1000)+' ms\n'+s.entries.map(f=>f.name.trim().replace(/ +/,'.')+' '+f.size+' B · '+f.sha.slice(0,10)).join('\n')
 }
 if(s.session){
   const probe=s.interaction
   $('interaction').hidden=!probe
   if(probe)$('interaction').textContent='触点 #'+probe.sequence+' · 已注入 · 状态读取 '+probe.reads+
     ' 次 · 应用点击 '+(probe.clicks??'未知')+' · '+(probe.visible?probe.changed?'画面已变化':'画面未变':'显示异常')
   $('orientation').textContent=s.native?'触摸 · 原生竖屏':'触摸 · 逻辑横屏'
   $('sessionState').textContent='GPIO0 '+(s.down?'LOW':'HIGH')+' · X '+s.x+' · '+(s.diagnostic||'LCD 可见')+(s.point?' · 触点 '+s.point.join(','):'')+(s.cycles?' · 重启 '+s.cycles+(s.retained?' · NVS 已保留':' · 无 NVS'):'')
   if(changed)$('events').open=false
 }
 for(const el of all('.shortcuts [data-a]')){
   el.hidden=!s.actions.includes(el.dataset.a)
   el.dataset.original??=el.textContent
   const tilt={prev:'左倾',press:'水平',next:'右倾',off:'IMU 断线'}
   const media={prev:'新卡',press:'录制 WAV',next:'重启回放',off:'录制中换卡'}
   const session={prev:'X −6000',next:'X +6000',press:'BOOT 短按',down:'按住 BOOT',up:'松开 BOOT',off:'IMU 断线'}
   el.textContent=(s.session&&session[el.dataset.a])||(t.adapter==='media'&&media[el.dataset.a])||(t.adapter==='tilt'&&tilt[el.dataset.a])||el.dataset.original
 }
 $('chip').textContent=t.chip.toUpperCase().replace('ESP32','ESP32-')
 $('model').textContent=boards[t.board]
 $('mode').value=s.mode
 $('plate').textContent=[boards[t.board],t.chip.toUpperCase(),s.digest.slice(0,16)].join('\n')
 $('lcd').hidden=!s.png;$('counter').hidden=!!s.png
 if(s.png)$('lcd').src='data:image/png;base64,'+s.png
 else $('counter').textContent=t.adapter==='uart'?'UART':(s.enabled?'GPIO 计数 ':'编码器计数 ')+s.count
 $('coords').textContent=s.png?'320 × '+(s.height??172)+'　RGB565':'无 LCD · '+(t.adapter==='gpio'?'GPIO 输入':'串口输出')
 $('pins').textContent=Object.entries(t.pins).map(([k,v])=>k.padEnd(10)+' GPIO '+v).join('\n')
 $('digest').textContent=s.digest
 $('metrics').replaceChildren();$('media').replaceChildren()
 function row(root,k,v){
  const div=document.createElement('div'),b=document.createElement('strong')
  div.textContent=k;b.textContent=v;div.append(b);$(root).append(div)
 }
 row('metrics','虚拟时间 / ms',(s.us/1000).toFixed(1));row('metrics','SPI 事务',s.spi)
 row('metrics','I²C 读取',s.reads);row('metrics',s.mediaState?'功放输出块':'I²S 输出块',s.mediaState?.blocks??s.blocks??'—')
 if(s.session){
   row('media','BSP',s.bsp==='matched'?'已匹配':'无标记 · 接线待核')
   row('media','I²C NACK',s.nacks+(s.lastNack==null?'':' · 0x'+s.lastNack.toString(16)))
   row('media','未选中 SPI',s.ignored)
 }
 if(s.enabled)row('media','GPIO6',s.output?'HIGH':'LOW')
 row('media','LCD',s.png?(s.visible?'可见':'熄屏'):'未配置')
 if(s.touch)row('media','FT6336',s.stage==='ready'?'点屏录音':'点屏重启回放')
 if(t.adapter==='media')row('media','虚拟卡',({ready:'待录制',saved:'已保存',recovered:'换卡后已保存',played:'回放已校验'})[s.stage])
 if(t.services.includes('media')){
  row('media','TF 卡',s.storageError||(!s.card?'未插入':s.rec?'录音中':s.mode==='readonly'?'只读':s.mode==='full'?'已满':'已插入'))
  row('media','麦克风',s.pcm?'双声道标记':'无输入')
  for(const file of s.files||[])if(!file.name.startsWith('KEEP'))row('media',file.name.trim().replace(/ +/,'.'),file.bytes+' B')
 }
 terminal()
 status((s.custom?'自定义 · ':'')+(s.mode==='normal'?'':$('mode').selectedOptions[0].text+' · ')+(s.rec?'录音中':'可输入'))
}
async function request(data){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,rev})})
 const x=await r.json()
 if(x.error)throw Error(x.error)
 rev=x.rev
 if(data.op==='attach'&&x.empty)throw Error('会话已结束，请刷新')
 if(!['step','event'].includes(data.op)||['power','primaryCard','fullCard','readonlyCard'].includes(data.action)){
   clearScope()
   $('directory').textContent=$('exportStatus').textContent=''
 }
 if(x.catalog){refresh(x.catalog);upload=null;results=[];data={op:'boot'}}
 if(data.op!=='step'&&data.op!=='event'){
   trace=[];touchSpan=null
   $('actionRange').length=1
 }
 if(data.action==='eject')$('directory').textContent=''
 recordSpan(data,x)
 if(trace.length>=2048)trace.shift()
 trace.push({action:data.action||data.op,us:x.us,span:x.span,frame:x.frame,count:x.count,rec:x.rec,mode:x.mode})
 render(x,data.op==='step'&&['prev','next'].includes(data.action)&&!x.custom&&x.mode==='normal'&&target().services.includes('menuFrame'))
 return x
}
async function guard(fn){
 if(busy)return
 lock(true)
 try{await fn()}catch(e){
   if(s)select(s.id)
   const msg=e.message==='STALE_TAB'?'其他标签页已操作，请刷新':e.message
   status(msg.slice(0,86));$('warn').textContent=msg
 }finally{
   lock(false)
   if(queuedGesture){
     const next=queuedGesture
     queuedGesture=null
     if(s?.session&&!streaming)guard(next)
   }
 }
}
function boot(id,mode='normal',file=null){
 status('启动固件…')
 return guard(async()=>{await request({op:'boot',id,mode,upload:file});upload=file})
}
$('board').onchange=()=>boot(targets.find(t=>t.board===$('board').value).id)
$('fw').onchange=()=>boot(target().id)
$('builtin').onclick=()=>boot(target().id)
$('restart').onclick=()=>{
 if(!s?.session||confirm('冷启动将丢弃当前内存卡、NVS 和未保存进度。继续？'))boot(target().id,'normal',upload)
}
$('framePng').onclick=()=>{
 const a=document.createElement('a')
 a.download=s.digest.slice(0,12)+'-'+s.us+'us.png'
 a.href='data:image/png;base64,'+s.png
 a.click()
}
$('apply').onclick=()=>boot(target().id,$('mode').value,upload)
function act(a,point){
 if(!busy&&!streaming&&s?.actions.includes(a)){status('执行中…');guard(()=>request({op:'step',action:a,point}))}
}
for(const el of all('[data-a]'))el.onclick=()=>act(el.dataset.a)
$('unit').onwheel=e=>{if(s?.actions.includes('next')){e.preventDefault();act(e.deltaY>0?'next':'prev')}}
document.onkeydown=e=>{
 if(e.target.closest('#sourcePanel,#events')||e.repeat||document.querySelector('dialog[open]')||e.target.closest('button,input,select,a,textarea,[contenteditable]'))return
 const a={ArrowLeft:'prev',ArrowRight:'next',Enter:'press',ArrowUp:'upKey',ArrowDown:'downKey'}[e.key]
 if(a&&!(e.key==='Enter'&&e.target.tagName==='BUTTON')){e.preventDefault();act(a)}
}
$('history').onclick=()=>{history=!history;terminal()}
$('save').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,state:{...s,png:undefined},trace,results},null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download=s.id+'-trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('upload').onclick=()=>{$('warn').textContent='';$('modal').showModal()}
$('cancel').onclick=()=>$('modal').close()
$('import').onsubmit=async e=>{
 e.preventDefault()
 const f=$('binary').files[0],m=$('manifest').files[0]
 try{
   if(f.size>16777216||m?.size>16384)throw Error('文件过大')
   const x=m?JSON.parse(await m.text()):{auto:true},bytes=new Uint8Array(await f.arrayBuffer())
   let data=''
   for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
   const file={...x,data:btoa(data)}
   $('warn').textContent='正在校验和启动…'
   await boot(target().id,'normal',file)
   if(upload===file)$('modal').close()
 }catch(err){$('warn').textContent=err.message}
}
for(const el of all('[data-tab]'))el.onclick=()=>{
 for(const item of all('[data-tab]'))item.classList.toggle('active',item===el)
 for(const item of all('article'))item.hidden=item.id!==el.dataset.tab
}
function tests(ids){
 guard(async()=>{
  results=[]
  for(const i of ids){
    const b=$('case'+i)
    b.textContent=caseName(i)+'　运行中';status('回归 · '+caseName(i))
    try{
     await request({op:'case',i});upload=null;b.textContent=caseName(i)+'　✓ 通过'
     results.push({i,pass:true,rows:s.rows})
    }catch(e){b.textContent=caseName(i)+'　失败 · '+e.message;results.push({i,pass:false,error:e.message})}
  }
  status('已通过 '+results.filter(x=>x.pass).length+' / '+ids.length+' · 当前 '+target().board)
 })
}
$('run').onclick=()=>tests(cases.map((_,i)=>i))
pose.oninput=()=>{view('tilt');unit.style.setProperty('--yaw',pose.value+'deg')}
function view(v){
 lastView=v;$('unit').className=v+(s?.height===240?' landscape':'')
 for(const el of all('.group button'))el.classList.toggle('active',el.id===v)
}
for(const el of all('.group button'))el.onclick=()=>view(el.id)

$('orientation').onclick=()=>act(s.native?'logical':'native')
const lcd=$('lcd')
lcd.draggable=false
lcd.style.touchAction='none'
function position(e){
 const rect=lcd.getBoundingClientRect()
 const zoom=Number(getComputedStyle($('space')).zoom)||1
 const fractions=$('unit').classList.contains('flat')?
   [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height]:
   [e.offsetX/(zoom*lcd.clientWidth),e.offsetY/(zoom*lcd.clientHeight)]
 return fractions.map((fraction,i)=>{
   const size=i?240:320
   return Math.max(0,Math.min(size-1,Math.floor(fraction*size)))
 })
}
lcd.onclick=e=>{
 if(s?.touch)act(s.stage==='ready'?'press':'next',position(e))
}
// Keep down and release ordered even when a refresh takes longer than a tap.
let pointer,move,endTouch=false,queuedGesture
function finish(e){
 if(pointer===undefined||e.pointerId!==undefined&&pointer!==e.pointerId)return
 pointer=undefined
 endTouch=true
}
lcd.onpointerup=lcd.onpointercancel=lcd.onlostpointercapture=finish
window.addEventListener('blur',finish)
lcd.onpointerdown=e=>{
 if(!s?.session||!s.actions.includes('contact')||pointer!==undefined||endTouch||streaming||e.button!==0||!e.isPrimary)return
 pointer=e.pointerId
 lcd.setPointerCapture(pointer)
 const point=position(e)
 const send=(action,point)=>request({op:'step',action,point})
 const gesture=async()=>{
   try{
     await send('contact',point)
     let due=performance.now()+50
     while(!endTouch||move){
       if(auto&&!endTouch&&performance.now()<due||!auto&&!move){
         await new Promise(resolve=>setTimeout(resolve,10));continue
       }
       const next=move
       move=null
       due=performance.now()+50
       if(next)await send('contact',next)
       else await send('tick')
     }
     await send('release')
     // Allow LVGL's post-release transition to settle while paused.
     if(!auto)for(let i=0;i<5;i++)await send('tick')
   }finally{pointer=undefined;move=null;endTouch=false}
 }
 if(busy){queuedGesture=gesture;return}
 guard(gesture)
}
lcd.onpointermove=e=>{
 const [x,y]=position(e)
 if(pointer===e.pointerId)move=[x,y]
 $('coords').textContent='LCD　X '+x+'　Y '+y
}
const raf=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())))
$('bench').onclick=()=>guard(async()=>{
 if(!s?.png)throw Error('请选择 屏幕板')
 const saved=lastView,space=$('space'),el=$('knob'),samples={}
 space.classList.add('measuring')
 space.scrollIntoView({block:'center'})
 const probe=document.createElement('i')
 probe.style.cssText='position:absolute;pointer-events:none;width:0;height:0'
 $('screen').style.position='relative'
 $('screen').append(probe)
 const onProbe=e=>{e.stopImmediatePropagation();el.classList.toggle('pulse')}
 el.addEventListener('pointerdown',onProbe,true)
 try{
  for(const v of ['flat','tilt']){
   view(v);await raf()
   for(const [x,y] of [[4,4],[315,4],[4,167],[315,167],[160,86]]){
     probe.style.left=x+'px';probe.style.top=y+'px'
     const r=probe.getBoundingClientRect()
     if(document.elementFromPoint(r.x,r.y)!==$('lcd'))throw Error('LCD 热点不匹配 '+v+' '+x+','+y)
   }
   const cost=[],frame=[]
   for(let i=0;i<60;i++){
    const t=await raf(),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
    const hit=document.elementFromPoint(x,y)
    if(hit!==el)throw Error('请保持设备在视口内')
    hit.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,bubbles:true}))
    void el.offsetHeight
    cost.push(performance.now()-t)
    frame.push(await raf()-t)
   }
   const p95=a=>[...a].sort((a,b)=>a-b)[56]
   samples[v]={handler:p95(cost),frame:p95(frame),cost,intervals:frame}
  }
  const delta=samples.tilt.frame-samples.flat.frame
  status('下一帧 P95　'+samples.flat.frame.toFixed(2)+' / '+samples.tilt.frame.toFixed(2)+' ms　Δ '+delta.toFixed(2))
  results.push({samples,delta})
 }finally{
  el.removeEventListener('pointerdown',onProbe,true);probe.remove();el.classList.remove('pulse')
  view(saved);space.classList.remove('measuring')
 }
})
$('timing').onclick=()=>guard(async()=>{
 if(!target()?.services.includes('menuFrame')||s.custom||s.rec||s.mode!=='normal'||s.focus!==0)throw Error('请先在内置菜单 首页冷启动')
 $('space').scrollIntoView({block:'center'})
 const times=[],stages=[]
 for(let i=0;i<30;i++){
   const before=s.frame,start=performance.now()
   await request({op:'step',action:i%2?'prev':'next'})
   if(s.frame===before||s.focus!==1-i%2)throw Error('菜单未按预期变化')
   const response=performance.now()
   await $('lcd').decode();const decoded=performance.now()
   await raf();await raf()
   stages.push([s.serverMs,response-start,decoded-response,performance.now()-decoded])
   times.push(performance.now()-start)
   status('测量中 '+(i+1)+' / 30')
 }
 const sorted=[...times].sort((a,b)=>a-b)
 status('固件到绘制 P95 '+sorted[28].toFixed(1)+' ms · P99 '+sorted[29].toFixed(1)+' ms')
 results.push({times,p95:sorted[28],p99:sorted[29]})
 const reply=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'timing',rev,times,stages,pose:lastView})})
 if(!reply.ok)throw Error('计时结果保存失败')
})
refresh(catalog)
if(catalog.attached)guard(()=>request({op:'attach'}))
else boot(preferred)
let capture
const canvas=$('waves'),ctx=canvas.getContext('2d')
function clearScope(){
 capture=null
 ctx.clearRect(0,0,canvas.width,canvas.height)
 $('detail').textContent=''
 $('summary').textContent='读取采样以查看当前会话。GPIO 显示电平，其他通道标注事务。'
 $('json').disabled=$('vcd').disabled=true
}
function detail(index){
 $('detail').textContent=capture.events.slice(index,index+8).map(e=>e.us+' μs   '+e.bus.toUpperCase().padEnd(6)+e.label+(e.level===null?'':' = '+Number(e.level))).join('\n')
}
function recordSpan(data,x){
 const list=$('actionRange'),span=x.span
 const action=data.op==='event'?parseEvent(data.line)?.type:data.action
 if(span&&span.end>span.first){
   const label=action||data.op
   list.add(new Option('#'+rev+' · '+label+' · '+Math.round(x.us/1000)+' ms',span.first+'-'+span.end),1)
   if(list.length>65)list.remove(65)
 }
 const sequence=x.interaction?.sequence
 if(!sequence)touchSpan=null
 else if(span&&sequence!==s?.interaction?.sequence)touchSpan={...span,sequence}
 // Capture streams can send idle TOUCH up samples long after the actual release.
 else if(touchSpan&&(action==='touch'||action==='contact'||(action==='release'&&s.point)))touchSpan.end=span.end
 $('locate').hidden=!touchSpan
}
function draw(){
 const {events,total,dropped}=capture
 $('summary').textContent='命中 '+events.length+' / '+total+'　已覆盖 '+dropped+'　·　点击波形定位事件'
 if(!events.length){$('summary').textContent+=' · 无匹配，请检查总线和触发条件';return}
 const first=events[0].us,end=events.at(-1).us,scale=970/Math.max(1,end-first)
 const groups=Map.groupBy(events,e=>e.bus==='gpio'?e.label:e.bus.toUpperCase())
 canvas.height=groups.size*32+32
 ctx.font='14px monospace'
 ctx.fillStyle='#b1cdd4'
 for(let i=0;i<=4;i++){
   ctx.textAlign=i===4?'right':'left'
   ctx.fillText(Math.round(first+(end-first)*i/4)+' μs',i===4?1066:68+i*242,18)
 }
 ctx.textAlign='left'
 let y=46
 for(const [name,group] of groups){
   ctx.fillStyle='#c6f5ea';ctx.fillText(name,10,y)
   ctx.fillStyle='#25424d';ctx.fillRect(96,y-4,970,1)
   ctx.strokeStyle='#50ebc1';ctx.beginPath()
   let prev
   for(const e of group){
     const x=96+(e.us-first)*scale
     if(e.level===null){ctx.moveTo(x,y+5);ctx.lineTo(x,y-13)}
     else{
       if(prev!==undefined)ctx.lineTo(x,prev)
       prev=e.level?y-12:y+4
       ctx.lineTo(x,prev)
     }
   }
   if(prev!==undefined)ctx.lineTo(1066,prev)
   ctx.stroke();y+=32
 }
 detail(0)
}
canvas.onclick=e=>{
 if(!capture?.events.length)return
 const events=capture.events
 const at=events[0].us+(events.at(-1).us-events[0].us)*(e.offsetX*canvas.width/canvas.clientWidth-96)/970
 const index=events.findIndex(e=>e.us>=at)
 detail(index<0?events.length-1:index)
}
function readScope(range){
 return guard(async()=>{
 clearScope()
 const body=JSON.stringify({op:'trace',rev,bus:$('bus').value,trigger:$('trigger').value,range:range?range.split('-').map(Number):undefined})
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body})
 const x=await r.json()
 if(!r.ok)throw Error(x.error)
 if(range){
   const [first]=range.split('-').map(Number)
   if(first<x.dropped){$('summary').textContent='该操作的采样已被覆盖，请重新执行';return}
 }
 capture=x
 draw()
 $('json').disabled=!x.events.length
 $('vcd').disabled=!x.events.some(e=>e.bus==='gpio')
 })
}
$('capture').onclick=$('actionRange').onchange=()=>readScope($('actionRange').value)
$('locate').onclick=()=>{
 if(!touchSpan||busy)return
 if($('dock').value==='hidden')$('dock').value='bottom'
 $('bus').value='all';$('trigger').value=''
 const list=$('actionRange')
 const item=new Option('触点 #'+touchSpan.sequence,touchSpan.first+'-'+touchSpan.end)
 list.querySelector('[data-touch]')?.remove()
 item.dataset.touch='';list.add(item,1);item.selected=true
 readScope(item.value).then(()=>$('waves').scrollIntoView({block:'nearest'}))
}
for(const format of ['json','vcd'])$(format).onclick=()=>{
 if(!capture)return
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([format==='json'?JSON.stringify(capture.events):capture.vcd]))
 a.download='espvex.'+format;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('bus').onchange=$('trigger').oninput=clearScope
clearScope()

const reloadBuild=()=>guard(()=>request({op:'reload'}))
$('reload').onclick=reloadBuild
let attempted=active
setInterval(async()=>{
 if(s?.session||s?.custom||busy||document.hidden||!$('follow').checked||document.querySelector('dialog[open]'))return
 try{
   const r=await fetch('/revision')
   if(!r.ok)return
   const next=(await r.json()).active
   if(next&&next!==active&&attempted!==next&&!busy){
     attempted=next
     await reloadBuild()
   }
 }catch{status('连接中断 · 请检查本地服务')}
},1500)

let design
function descriptor(){
 const pins=Object.fromEntries([...$('routes').querySelectorAll('select')].map(el=>[el.name,Number(el.value)]))
 return {abi:1,id:'user.'+$('alias').value,chip:design.chip,
   driver:design.edge?'gpio':'serial',capabilities:design.edge?['gpio','uart']:['uart'],pins}
}
function preview(){
 const b=descriptor(),keys=Object.keys(b.pins),pins=Object.values(b.pins)
 const valid=new Set(pins).size===pins.length
 const changes=keys.filter(k=>design.pins[k]!==b.pins[k]).map(k=>k.toUpperCase()+' '+design.pins[k]+' → '+b.pins[k])
 $('problem').textContent=valid?(changes.join(' · ')||'接线未变')+'。保存后用同一固件启动新板，原板不变。':'引脚冲突，请为每个信号分配独立引脚。'
 $('applyBoard').disabled=$('exportBoard').disabled=!valid
 const g=$('diagram').getContext('2d')
 g.fillStyle='#102d34';g.fillRect(0,0,960,320)
 g.font='bold 24px monospace'
 g.fillStyle='#a5c3c5';g.fillText('SIGNAL',46,46);g.fillText(design.chip.toUpperCase(),755,46)
 keys.forEach((key,i)=>{
   const y=keys.length===1?170:102+80*i
   const end=design.edge?102+80*(pins[i]-4):170
   g.fillStyle=g.strokeStyle=!valid?'#ffaf96':['#58e4c6','#ffbf69','#b5b5ff'][i]
   g.lineWidth=5;g.beginPath();g.moveTo(184,y);g.bezierCurveTo(460,y,475,end,754,end);g.stroke()
   for(const [x,h] of [[184,y],[754,end]]){g.beginPath();g.arc(x,h,9,0,Math.PI*2);g.fill()}
   g.fillText(key.toUpperCase(),46,y+9);g.fillText('GPIO '+pins[i],788,end+9)
 })
}
$('edit').onclick=()=>{
 if(!editable())return
 const current=target()
 design={chip:current.chip,edge:current.adapter==='gpio',source:current.id,pins:current.pins}
 $('hint').textContent=current.board+' · '+current.title+' · '+current.digest.slice(0,7)
 $('routes').replaceChildren()
 $('exchange').hidden=!design.edge
 const max={esp32c3:21,esp32c6:30,esp32s3:48}[design.chip]
 for(const [signal,pin] of Object.entries(current.pins)){
   const label=document.createElement('label'),el=document.createElement('select')
   label.textContent=signal.toUpperCase()
   el.name=signal
   const options=design.edge?(signal==='led'?[6]:[4,5]):Array.from({length:max+1},(_,i)=>i)
   for(const n of options)el.add(new Option('GPIO '+n,n))
   el.value=pin;el.onchange=preview
   label.append(el);$('routes').append(label)
 }
 preview();$('editor').showModal()
}
$('dismiss').onclick=()=>$('editor').close()
$('exchange').onclick=()=>{
 const [a,b]=$('routes').querySelectorAll('select')
 ;[a.value,b.value]=[b.value,a.value]
 preview()
}
$('exportBoard').onclick=()=>{
 if(!$('wiring').reportValidity())return
 const b=descriptor(),a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)]))
 a.download=b.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('wiring').onsubmit=e=>{
 e.preventDefault()
 guard(async()=>{
   try{await request({op:'board',source:design.source,board:descriptor()});$('editor').close()}
   catch(err){$('problem').textContent=err.message;throw err}
 })
}

// Keep serial access in the browser. Forward parsed samples only.
let reader,abortLive,latest=0,auto=false
const source=(state,text)=>{
 $('sourceState').dataset.state=state
 $('sourceState').textContent=text
}
$('sourceOpen').onclick=()=>{
 $('events').open=true
 $('events').scrollIntoView({block:'nearest'})
}
function automate(value){
 auto=value
 $('advance').textContent=value?'暂停':'连续运行'
}
$('advance').onclick=()=>automate(!auto)
setInterval(()=>{
 if(auto&&s?.session&&!busy&&!streaming&&!document.hidden&&!document.querySelector('dialog[open]')){
   guard(async()=>{try{await request({op:'step',action:'tick'})}catch(e){automate(false);throw e}})
 }
},80)
setInterval(()=>{
 if(streaming&&latest&&performance.now()-latest>1800&&$('sourceState').dataset.state==='live')
   source('stale','数据过期 · 等待新样本')
},300)
const eventStatus=$('eventStatus')
if(!navigator.serial)eventStatus.textContent='当前浏览器无 Web Serial，可导入回放文件或使用无板输入。'
let savedEvents=[]
function stopInput(){
 streaming=false
 abortLive?.abort()
 if(reader)reader.cancel().catch(()=>{})
}
$('endInput').onclick=stopInput
let recording,queue
function identity(){
 const context=s.session?{native:s.native,clock:$('clockMode').value,inputs:s.inputs}:undefined
 return {board:catalog.boardDigest,firmware:s.digest,context}
}
function metrics(){
 const {merged,rejected,skipped,gaps,cancelled}=queue.stats
 const {p50,p95,max}=summary(recording.rows)
 $('eventMetrics').textContent='合并 '+merged+' · 拒绝 '+rejected+' · 跳过 '+skipped+' · 序号缺口 '+gaps+' · 取消 '+cancelled+
   ' · 重连 '+recording.reconnects+' · 导出保留最近 256 条，已移出 '+recording.truncated+
   ' · 窗口重启 '+recording.rows.filter(r=>r.reboot).length+' · 接收到显示 P50 / P95 / 最大 '+[p50,p95,max].map(x=>x.toFixed(1)).join(' / ')+' ms'
}
async function receive(iterable,live){
 if(streaming||busy||!s)return
 automate(false)
 streaming=true
 latest=0
 $('sourceSample').textContent=''
 source(live?'waiting':'file',live?'串口已选择 · 等待数据':'文件回放')
 savedEvents=[]
 queue=inputQueue()
 recording={schema:2,total:0,truncated:0,reconnects:0,...identity(),rows:[],stats:queue.stats}
 $('exportRun').disabled=$('exportInput').disabled=$('serialStart').disabled=$('replay').disabled=true
 lock(false)
 $('advance').disabled=true
 $('endInput').disabled=false
 let expected=rev
 try{
   const durations=!live&&s.session&&$('clockMode').value==='source'?sourceDurations(iterable):null
   for await(const item of iterable){
     if(!streaming)break
     if(rev!==expected||busy)throw Error('INPUT_SESSION_CHANGED')
     const {line,event,received}=live?item:{line:item,event:parseEvent(item),received:performance.now()}
     if(live&&!s.session&&(s.touch?['imu','IMU_LOST'].includes(event.type):event.type==='touch'||['down','up'].includes(event.action))){
       queue.stats.skipped++;continue
     }
     lock(true)
     try{
       const dispatchedMs=performance.now()
       const reboot=!s.actions.length&&s.id==='szp.tilt'
       const playback=s.touch&&s.stage!=='ready'
       if(reboot)await request({op:'boot',id:s.id})
       const response=await request({op:'event',line,duration:durations?.[recording.total]})
       expected=rev
       const responseMs=performance.now()
       await $('lcd').decode()
       await new Promise(resolve=>requestAnimationFrame(resolve))
       if(savedEvents.length===256){
         recording.rows.shift()
         savedEvents.shift()
         recording.truncated++
       }
       recording.total++
       recording.rows.push({line,seq:event.seq,sourceUs:event.sourceUs,receivedMs:received,dispatchedMs,
         injectedUs:s.injectedUs,guestUs:s.us,serverMs:response.serverMs,responseMs,displayMs:performance.now(),
         reboot:!!(reboot||playback),frame:s.frame,interaction:s.interaction})
       savedEvents.push(line)
       eventStatus.textContent=recording.total+' · '+line
       $('sourceSample').textContent=event.seq===undefined?line:'#'+event.seq+' · '+line.split(' ').slice(3).join(' ')
       if(live){latest=received;source('live','串口在线')}
       metrics()
     }finally{lock(false)}

   }
 }catch(e){eventStatus.textContent=e.message.slice(0,90);source('lost','输入中断 · '+e.message.slice(0,50))}
 finally{
   if(live&&rev===expected)try{await releaseInputs()}catch(e){source('lost',e.message)}
   if($('sourceState').dataset.state!=='lost')source('idle',live?'串口已断开':'回放结束')
   streaming=false
   queue.cancel()
   metrics()
   $('serialStart').disabled=!navigator.serial
   $('replay').disabled=false
   lock(false)
   $('advance').disabled=false
   $('endInput').disabled=true
   $('exportInput').disabled=!savedEvents.length
   $('exportRun').disabled=!savedEvents.length||!recording.board
 }
}
async function* serialLines(port){
 await port.open({baudRate:115200})
 let finished=false,error,wake
 const pending=queue.pending
 const pump=(async()=>{
   reader=port.readable.getReader()
   let line='',overflow=false
   while(streaming){
     const {done,value}=await reader.read()
     if(done)break
     for(const byte of value){
       if(byte===10){
         queue.push(overflow?'':line.trim(),performance.now())
         if(pending.length)wake?.()
         line='';overflow=false
       }else if(line.length<96)line+=String.fromCharCode(byte)
       else overflow=true
     }
   }
 })().catch(e=>{error=e}).finally(()=>{finished=true;wake?.()})
 try{
   while(streaming){
     if(error)throw error
     if(pending.length)yield pending.shift()
     else if(finished)break
     else await new Promise(resolve=>{wake=resolve})
   }
 }finally{
   if(reader&&!finished)await reader.cancel().catch(()=>{})
   await pump
   reader?.releaseLock()
   reader=null
   await port.close()
 }
}
$('serialStart').disabled=!navigator.serial
$('serialStart').onclick=async()=>{
 if(streaming||busy)return
 automate(false)
 try{
   const port=await navigator.serial.requestPort()
   abortLive=new AbortController()
   await receive(linked(port,abortLive.signal),true)
 }
 catch(e){eventStatus.textContent=e.name}
}
$('preset').onclick=async()=>{
 if(!s?.session||busy||streaming)return
 const media=!!s.mediaState
 const text=media?'发送录音机触屏序列，可能修改当前虚拟卡。请从空卡 Ready 开始。':'发送左右倾斜、回平及 BOOT 按下与松开。'
 if(!confirm(text))return
 const lines=Array.from({length:40},(_,i)=>{
   const y=({0:203,1:203,7:203,8:203,14:62,15:62})[i]
   const touch=y?'TOUCH down '+(239-y)+' 160':'TOUCH up'
   const sample=i===30?'KEY down':i===35?'KEY up':'ACCEL '+(i<10?-6000:i<20?6000:0)+' 0 8192'
   return 'EV3 '+(i+1)+' '+i*50000+' '+(media?touch:sample)
 })
 await receive(lines,false)
}
$('replay').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file)return
 try{
   if(file.size>262144)throw Error('EVENT_SIZE')
   await receive(readCapture(await file.text(),identity()),false)
 }catch(e){eventStatus.textContent=e instanceof SyntaxError?'EVENT_FORMAT':e.message}
}
$('exportRun').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({...recording,latencyMs:summary(recording.rows)})],{type:'application/json'}))
 a.download='capture.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('exportInput').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([savedEvents.join('\n')+'\n'],{type:'text/plain'}))
 a.download='events.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

async function releaseInputs(){
 if(!s?.session)return
 if(s.point)await request({op:'step',action:'release'})
 if(s.down)await request({op:'step',action:'up'})
}
async function* linked(port,signal){
 while(streaming&&!signal.aborted){
   try{yield* serialLines(port)}
   catch(e){
     if(!['NetworkError','NotFoundError'].includes(e.name))throw e
   }
   if(s?.session&&(s.point||s.down)){
     for(const line of [s.point&&'EV3 0 0 TOUCH cancel',s.down&&'EV3 0 0 KEY up'].filter(Boolean))
       yield {line,event:parseEvent(line),received:performance.now()}
   }
   if(!streaming||signal.aborted||!$('reconnect').checked||!navigator.serial.addEventListener)return
   source('lost','连接中断 · 等待原端口 15 秒')
   if(!await waitForPort(navigator.serial,port,signal)){
     source('idle',signal.aborted?'已停止':'已断开 · 请重新选择端口')
     return
   }
   queue.cancel()
   queue.boundary()
   recording.reconnects++
   latest=0
   source('waiting','已重连 · 等待数据')
 }
}
