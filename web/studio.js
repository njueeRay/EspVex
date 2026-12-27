import {variant} from './variant.mjs'
const $=id=>document.getElementById(id)
const roles={i2c:['scl','sda'],spi:['clk','mosi','cs','dc'],i2s:['bclk','ws','dout','din']}
const colors={i2c:'#087c70',spi:'#8551aa',i2s:'#3169a8',gpio:'#bc671b'}
const max={esp32s3:48,esp32c6:30,esp32c3:21}
const types={i2c:['ft6336','pca9557','page-eeprom','es7210','es8311','qmi8658a','pn532'],spi:['dcs565','ram-card'],i2s:['pcm-loop']}
const field={i2c:'addr',spi:'cs',i2s:'slot'}
const history10=[],extras=new Map()
let spec,selected='ctrl',pending,scale=1,drag,freePin=4,bit=1,edges=[],ports=new Map()
function el(tag,parent,text,cls){
 const node=document.createElement(tag)
 if(text!==undefined)node.textContent=text
 if(cls)node.className=cls
 parent.append(node)
 return node
}
function button(parent,text,fn,cls){
 const b=el('button',parent,text,cls)
 b.onclick=fn
 return b
}
function say(text,bad=false){$('message').textContent=text;$('message').className=bad?'bad':''}
const find=(s,id)=>[...s.buses,...s.parts].find(x=>x.id===id)
function validate(s){
 if(!Object.hasOwn(max,s.chip)||!Array.isArray(s.buses)||!Array.isArray(s.parts)||s.buses.length>16||s.parts.length>32)throw Error('设计格式或容量错误')
 const names=new Set(['cpu','constructor','prototype']),used=new Set()
 for(const n of [...s.buses,...s.parts]){
   if(typeof n.id!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(n.id)||names.has(n.id))throw Error('设备标识重复或无效')
   names.add(n.id)
 }
 for(const b of s.buses)if(!Object.hasOwn(roles,b.type))throw Error('总线类型错误')
 for(const [id,pins] of Object.entries(s.wiring)){
   const b=s.buses.find(b=>b.id===id)
   for(const [k,pin] of Object.entries(pins)){
     if(!b||!roles[b.type].includes(k)||!Number.isInteger(pin)||pin<0||pin>max[s.chip]||used.has(pin))throw Error('GPIO 冲突或超出芯片范围')
     used.add(pin)
   }
 }
 for(const p of s.parts){
   const t=s.buses.find(b=>b.id===p.bus)?.type
   if(!types[t]?.includes(p.driver))throw Error('接口不匹配或未安装插件')
   const port=p[field[t]],key=p.bus+':'+port
   if(!Number.isInteger(port)||port<(t==='i2c'?8:0)||port>(t==='i2c'?119:63)||used.has(key))throw Error('地址或端口冲突')
   used.add(key)
   if(p.driver==='dcs565'){
     for(const k of ['reset','backlight']){
       const w=p[k]
       if(typeof w!=='boolean'&&(!Array.isArray(w)||find(s,w[0])?.driver!=='pca9557'||!Number.isInteger(w[1])||w[1]<0||w[1]>7))throw Error('面板控制线错误')
     }
   }
 }
 for(const pos of Object.values(s.layout))if(!Array.isArray(pos)||pos.length!==2||!pos.every(n=>Number.isFinite(n)&&n>=0&&n<=8000))throw Error('坐标错误')
}
function change(edit,id=selected){
 try{
   const s=structuredClone(spec)
   edit(s);validate(s)
   history10.push(spec)
   if(history10.length>50)history10.shift()
   spec=s;selected=id;pending=null;invalidate()
   render();say('设计已更新 · 点击运行验证事务')
 }catch(e){pending=null;render();say(e.message,true)}
}
function tile(n,x,y,type,meta,cls=''){
 const card=el('div',$('nodes'),undefined,'tile '+cls+(selected===n.id?' selected':''))
 const pos=spec.layout[n.id]||[x,y]
 card.style.left=pos[0]+'px';card.style.top=pos[1]+'px'
 card.style.setProperty('--wire',colors[type])
 const h=button(card,n.id==='cpu'?spec.chip.toUpperCase():n.id,()=>{selected=n.id;inspect();highlight()},'title')
 card.dataset.node=n.id
 h.onpointerdown=e=>{
   if(e.button!==0)return
   h.setPointerCapture(e.pointerId)
   drag={x:e.clientX,y:e.clientY,pos,card,id:n.id}
 }
 h.onpointermove=e=>{
   if(!drag||drag.card!==card)return
   const clamp=v=>Math.max(0,Math.min(8000,Math.round(v)))
   card.style.left=clamp(pos[0]+(e.clientX-drag.x)/scale)+'px'
   card.style.top=clamp(pos[1]+(e.clientY-drag.y)/scale)+'px'
   draw()
 }
 h.onpointerup=()=>{
   if(!drag)return
   drag=null
   const point=[card.offsetLeft,card.offsetTop]
   if(point.some((v,i)=>v!==pos[i]))change(s=>{s.layout[n.id]=point},n.id)
 }
 h.onpointercancel=()=>{drag=null;render()}
 el('div',card,meta,'meta')
 return card
}
function highlight(){
 for(const card of $('nodes').children)card.classList.toggle('selected',card.dataset.node===selected)
}
function port(card,key,label,out=false){
 const p=button(card,label,()=>connect(key),'port'+(out?' out':''))
 p.dataset.port=key;ports.set(key,p)
}
function connect(key){
 if(!pending){pending=key;ports.get(key).classList.add('armed');say('选择另一端 · Esc 取消');return}
 let a=pending.split(':'),b=key.split(':')
 pending=null
 if(['pin','device','ctrl'].includes(a[0]))[a,b]=[b,a]
 change(s=>{
   if(a[0]==='gpio'&&b[0]==='pin'){
     s.wiring[b[1]]??={}
     s.wiring[b[1]][b[2]]=Number(a[1])
   }else if(a[0]==='bus'&&b[0]==='device'){
     const device=find(s,b[1])
     if(find(s,device.bus).type!==find(s,a[1]).type)throw Error('总线类型不匹配')
     device.bus=a[1]
   }else if(a[0]==='out'&&b[0]==='ctrl')find(s,b[1])[b[2]]=[a[1],Number(a[2])]
   else throw Error('请选择匹配的两个端口')
 },b[1]||selected)
}
function draw(){
 const cards=[...$('nodes').children]
 const w=Math.max(800,...cards.map(n=>n.offsetLeft+200)),h=Math.max(540,...cards.map(n=>n.offsetTop+n.offsetHeight+40))
 for(const [k,v] of [['width',w],['height',h]]){$('canvas').style[k]=v+'px';$('extent').style[k]=v*scale+'px'}
 $('canvas').style.transform='scale('+scale+')'
 $('zoom').textContent=Math.round(scale*100)+'%'
 const svg=$('wires')
 svg.replaceChildren()
 const xy=p=>[p.parentNode.offsetLeft+(p.classList.contains('out')?168:0),p.parentNode.offsetTop+p.offsetTop+14]
 for(const [a,b,t] of edges){
   const [x,y]=xy(ports.get(a)),[u,v]=xy(ports.get(b)),k=Math.max(38,Math.abs(u-x)*.5)
   const line=document.createElementNS('http://www.w3.org/2000/svg','path')
   let d='M'+x+' '+y+' C'+(x+k)+' '+y+' '+(u-k)+' '+v+' '+u+' '+v
   if(a.startsWith('out:')&&u<=x&&v>y){
     const offset=b.endsWith(':reset')?9:16
     const lane=ports.get(b).parentNode.offsetTop-offset
     d='M'+x+' '+y+' H'+(x+offset)+' V'+lane+' H'+(u-offset)+' V'+v+' H'+u
   }
   line.setAttribute('d',d)
   line.setAttribute('stroke',colors[t]);line.setAttribute('fill','none');line.setAttribute('stroke-width','2.4')
   line.setAttribute('stroke-linejoin','round')
   svg.append(line)
 }
}
function number(title,value,fn,limit){
 const l=el('label',$('inspect'),title),i=el('input',l)
 i.type='number';i.min=0;i.max=limit;i.value=value
 i.onchange=()=>fn(i.valueAsNumber)
}
function sourceLabel(line){
 return line.gpio===undefined?line.expander+'.P'+line.bit:'GPIO'+line.gpio
}
function inspect(){
 const panel=$('inspect'),links=$('links')
 panel.replaceChildren();links.replaceChildren()
 for(const [name,line] of Object.entries(spec.lines||{})){
   const wire=sourceLabel(line)
   el('div',links,name+' · '+wire+(line.activeLow?' 低有效':' 高有效'))
 }
 if(board?.media){
   for(const [bus,pins] of Object.entries({'I²S':board.media.i2s,SDMMC:board.media.sdmmc}))
     el('div',links,bus+' · '+Object.entries(pins).map(([k,v])=>k+' '+v).join(' / '))
 }
 const n=find(spec,selected)
 el('b',panel,n?.id||spec.chip.toUpperCase())
 number('添加可用 GPIO 端口',freePin,v=>{if(Number.isInteger(v)&&v>=0&&v<=max[spec.chip]){freePin=v;render()}else say('超出芯片范围',true)},max[spec.chip])
 if(n?.driver){
   const t=find(spec,n.bus).type,k=field[t]
   number(k==='addr'?'I²C 地址 · 十进制':k,n[k],v=>change(s=>{find(s,n.id)[k]=v}),t==='i2c'?119:63)
   if(n.driver==='pca9557')number('扩展器输出位',bit,v=>{if(Number.isInteger(v)&&v>=0&&v<=7){bit=v;render()}},7)
   button(panel,'删除设备',()=>change(s=>{
     s.parts=s.parts.filter(p=>p.id!==n.id);delete s.layout[n.id]
     for(const p of s.parts)for(const key of ['reset','backlight'])if(p[key]?.[0]===n.id)p[key]=true
   },'cpu'))
 }else if(n){
   $('target').value=n.id;palette()
   button(panel,'删除空总线',()=>change(s=>{
     if(s.parts.some(p=>p.bus===n.id))throw Error('先移走总线上的设备')
     s.buses=s.buses.filter(b=>b.id!==n.id);delete s.wiring[n.id];delete s.layout[n.id]
   },'cpu'))
 }
 for(const [bus,pins] of Object.entries(spec.wiring))for(const [role,pin] of Object.entries(pins)){
   button(links,'GPIO'+pin+' → '+bus+'.'+role+' ×',()=>change(s=>{delete s.wiring[bus][role]}))
 }
 for(const p of spec.parts)for(const k of ['reset','backlight'])if(Array.isArray(p[k])){
   button(links,p[k].join('.')+' → '+p.id+'.'+k+' ×',()=>change(s=>{find(s,p.id)[k]=true}))
 }
}
function nextId(base){
 let i=1
 while(find(spec,base+i))i++
 return base+i
}
function palette(){
 $('parts').replaceChildren()
 const bus=find(spec,$('target').value)
 if(!bus)return
 for(const driver of types[bus.type]){
   button($('parts'),driver,()=>{
     const id=nextId('part'),k=field[bus.type]
     let addr=extras.get(driver)?.address??({ft6336:56,qmi8658a:107,pn532:36,es7210:65,es8311:24}[driver])??(k==='addr'?32:0)
     while(spec.parts.some(p=>p.bus===bus.id&&p[k]===addr))addr++
     const part={id,driver,bus:bus.id,[k]:addr}
     if(driver==='dcs565')Object.assign(part,{width:320,height:240,reset:true,backlight:true})
     change(s=>s.parts.push(part),id)
     document.querySelector('[data-node="'+id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
   })
 }
}
function render(){
 edges=[];ports=new Map();$('nodes').replaceChildren()
 $('chip').value=spec.chip;$('undo').disabled=!history10.length
 const target=$('target').value
 $('target').replaceChildren()
 const cpu=tile({id:'cpu'},30,48,'gpio','MCU · GPIO','cpu')
 const pins=new Set([freePin,4,5,6,7,8,9,...Object.values(spec.wiring).flatMap(Object.values)])
 for(const p of [...pins].sort((a,b)=>a-b))port(cpu,'gpio:'+p,'GPIO '+p,true)
 let y=28
 for(const b of spec.buses){
   el('option',$('target'),b.id+' / '+b.type.toUpperCase()).value=b.id
   const card=tile(b,302,y,b.type,b.type.toUpperCase(),'bus')
   for(const k of roles[b.type]){
     const pin=spec.wiring[b.id]?.[k]
     port(card,'pin:'+b.id+':'+k,k==='cs'&&spec.lines?.select?'CS · '+sourceLabel(spec.lines.select):k.toUpperCase())
     if(pin!==undefined)edges.push(['gpio:'+pin,'pin:'+b.id+':'+k,'gpio'])
   }
   port(card,'bus:'+b.id,'设备接口',true)
   y+=card.offsetHeight+30
 }
 if(find(spec,target))$('target').value=target
 y=28
 for(const p of spec.parts){
   const t=find(spec,p.bus).type,k=field[t],c=tile(p,588,y,t,p.driver+' · '+(k==='addr'?'0x'+p.addr.toString(16):p[k]))
   port(c,'device:'+p.id,p.bus+' / '+t)
   edges.push(['bus:'+p.bus,'device:'+p.id,t])
   if(p.driver==='pca9557'){
     const bits=new Set([bit])
     for(const q of spec.parts)for(const w of [q.reset,q.backlight])if(w?.[0]===p.id)bits.add(w[1])
     for(const b of bits)port(c,'out:'+p.id+':'+b,'P'+b,true)
   }
   if(p.driver==='dcs565')for(const k2 of ['reset','backlight']){
     port(c,'ctrl:'+p.id+':'+k2,k2==='backlight'&&spec.lines?.backlight?'BL · '+sourceLabel(spec.lines.backlight)+(spec.lines.backlight.activeLow?' ↓':' ↑'):k2==='reset'&&board?.adapter==='szp'?'RST · EN':k2)
     if(Array.isArray(p[k2]))edges.push(['out:'+p[k2].join(':'),'ctrl:'+p.id+':'+k2,'gpio'])
   }
   y+=c.offsetHeight+26
 }
 $('count').textContent=spec.parts.length+' 设备 · '+edges.length+' 连线'
 $('choices').replaceChildren()
 for(const [key,p] of ports){
   button($('choices'),key.split(':').slice(1).join(' / '),()=>p.click())
 }
 $('summary').textContent=''
 palette();inspect();editor();draw()
}
let draft=false
function invalidate(){
 $('summary').textContent=''
 $('results').textContent='已修改 · 需要重新运行'
}
$('steps').oninput=invalidate
function editor(){
 const form=$('variant')
 if(draft)return
 form.oninput=()=>{draft=true;invalidate();say('板包草稿 · 请验证并应用')}
 form.replaceChildren()
 form.hidden=!(board?.adapter==='szp'&&board.media&&spec.lines)
 if(form.hidden)return
 el('summary',form,'派生板型 · BSP')
 function field(name,title,value){
   const label=el('label',form,title)
   const input=el('input',label)
   input.id='bsp-'+name
   input.type=typeof value==='number'?'number':'text'
   input.value=value
   return input
 }
 const id=field('id','新板包 ID',board.bsp?board.id:'lab-s3')
 const lines=structuredClone(spec.lines),media=structuredClone(board.media),addresses={}
 const readFields=[]
 function number(obj,k,key,title){
   const input=field(key,title,obj[k])
   readFields.push(()=>obj[k]=input.valueAsNumber)
 }
 for(const [name,line] of Object.entries(lines)){
   const gpio='gpio' in line
   number(line,gpio?'gpio':'bit',name,name+(gpio?' GPIO':' · IO 位'))
   const level=el('select',el('label',form,name+' 有效电平'))
   level.id='bsp-'+name+'-level'
   level.add(new Option('低','low'));level.add(new Option('高','high'))
   level.value=line.activeLow?'low':'high'
   readFields.push(()=>line.activeLow=level.value==='low')
 }
 for(const part of spec.parts.filter(p=>p.bus==='ctrl')){
   addresses[part.id]=part.addr
   number(addresses,part.id,part.id,part.id+' · I²C 十进制')
 }
 for(const bus of ['i2s','sdmmc'])for(const k of Object.keys(media[bus]))
   number(media[bus],k,k,k+' GPIO')
 button(form,'验证并应用',async()=>{
   try{
     readFields.forEach(fn=>fn())
     if(id.value==='szp-s3')throw Error('请使用新的板包 ID')
     const next=variant(read(),id.value,lines,media,addresses)
     const r=await fetch('/fabric',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)})
     if(!r.ok)throw Error((await r.json()).error)
     draft=false
     load(next)
     say(next.board.id+' · 回放通过，可导出 board.json')
   }catch(e){say(e.message,true)}
 }).id='bsp-apply'
}
let board
function read(){return {board,spec,steps:JSON.parse($('steps').value)}}
async function run(){
 if(draft)return say('请先验证并应用板包草稿',true)
 try{
   const r=await fetch('/fabric',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(read())})
   const result=await r.json()
   if(!r.ok)throw Error(result.error)
   $('results').textContent=result.results.map((v,i)=>String(i+1).padStart(2,'0')+'  '+v).join('\n')||'设备初始化完成'
   $('summary').textContent=$('results').textContent.slice(0,280)
   if(result.warnings?.length)$('results').textContent+='\n\n固件接入提示\n'+result.warnings.join('\n')
   say('重放完成 · '+result.results.length+' 个操作')
 }catch(e){say(e.message,true);$('summary').textContent='';$('results').textContent='运行失败'}
}
function load(c){
 const next=c.spec||c
 next.layout??={};next.wiring??={};next.chip??='esp32s3'
 validate(next)
 if(!Array.isArray(c.steps??[]))throw Error('操作序列错误')
 if(draft&&!confirm('放弃未应用的板包草稿？'))return
 draft=false
 board=c.board
 $('pack').value=board?.id||''
 $('results').textContent=''
 spec=next;selected=spec.buses[0]?.id||'cpu';freePin=4;pending=null;history10.length=0
 $('steps').value='[\n'+(c.steps||[]).map(s=>' '+JSON.stringify(s)).join(',\n')+'\n]'
 render();say('点选两个接口进行接线 · 拖动标题移动设备')
}
async function start(){
 const list=await (await fetch('/plugins')).json()
 if(!Array.isArray(list))throw Error('请检查已安装插件的完整性')
 for(const p of list){types.i2c.push(p.id);extras.set(p.id,p)}
 for(const type of Object.keys(types))button($('buses'),type.toUpperCase(),()=>{
   const id=nextId(type)
   change(s=>s.buses.push({type,id}),id)
 })
 const initial=await (await fetch('/mixed.json')).json()
 load({spec:initial,steps:[['i2c','ctrl',80,'0012',0],['i2c','ctrl',80,'00',1],['i2c','aux',80,'00',1]]})
 const packs=await (await fetch('/packs')).json()
 for(const p of packs.items||[])$('pack').add(new Option(p.id,p.id))
 async function choose(id){
   if(!id)return load({spec:structuredClone(initial),steps:[]})
   const r=await fetch('/packs/'+encodeURIComponent(id))
   if(!r.ok)throw Error('板包读取失败')
   load(await r.json())
   scale=Math.max(.4,Math.min(1,$('view').clientWidth/800,$('view').clientHeight/$('canvas').offsetHeight))
   draw()
   say(id+' · '+board.title)
 }
 $('pack').onchange=()=>choose($('pack').value).catch(e=>say(e.message,true))
 const view=$('view')
 scale=innerWidth<=760?1:Math.max(.45,Math.min(1,view.clientWidth/800,view.clientHeight/$('canvas').offsetHeight))
 draw()
 $('target').onchange=palette
 $('chip').onchange=()=>{freePin=4;change(s=>{s.chip=$('chip').value},'cpu')}
 $('fit').onclick=()=>{change(s=>{s.layout={}});scale=Math.max(.4,Math.min(1,$('view').clientWidth/800,$('view').clientHeight/$('canvas').offsetHeight));draw()}
 $('run').onclick=run
 $('undo').onclick=()=>{if(history10.length){spec=history10.pop();invalidate();pending=null;selected='cpu';freePin=4;render();say('已撤销')}}
 $('minus').onclick=()=>{scale=Math.max(.35,scale-.1);draw()}
 $('plus').onclick=()=>{scale=Math.min(1.8,scale+.1);draw()}
 $('zoom').onclick=()=>{scale=1;draw()}
 $('save').onclick=()=>{
   try{
     if(draft)throw Error('请先验证并应用板包草稿')
     const link=document.createElement('a')
     link.href=URL.createObjectURL(new Blob([JSON.stringify(read(),null,2)],{type:'application/json'}))
     link.download=board?'board.json':'espvex-design.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
   }catch(e){say(e.message,true)}
 }
 $('open').onclick=()=>$('file').click()
 $('file').onchange=async e=>{try{const f=e.target.files[0];if(f.size>262144)throw Error('文件过大');load(JSON.parse(await f.text()))}catch(err){say(err.message,true)}finally{e.target.value=''}}
 if(packs.initial)await choose(packs.initial)
 document.onkeydown=e=>{if(e.key==='Escape'){pending=null;render();say('已取消')}}
}
start().catch(e=>say(e.message,true))
