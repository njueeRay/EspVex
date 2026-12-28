fetch('/workspace').then(r=>r.json()).then(({running})=>{
 if(running){
   const link=document.getElementById('firmware')
   Object.assign(link,{href:'/',target:'_blank',rel:'noopener',title:'打开当前固件，保留本页工作'})
   link.removeAttribute('aria-disabled')
 }
}).catch(()=>{})
const el=id=>document.getElementById(id)
const config=()=>({spec:JSON.parse(el('spec').value),steps:JSON.parse(el('steps').value)})
function statusText(text,error=false){
 el('status').textContent=text
 el('status').classList.toggle('bad',error)
}
function dirty(){
 statusText('草稿已修改 · 回放后更新设备和响应')
 el('out').textContent='等待回放'
 for(const b of el('graph').querySelectorAll('button'))b.disabled=true
}
el('spec').oninput=el('steps').oninput=dirty
async function run(automatic=false){
 if(el('run').disabled)return
 for(const id of ['run','file','spec','steps'])el(id).disabled=true
 statusText('正在回放事务…')
 try{
   const c=config()
   const r=await fetch('/fabric',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)})
   const {results,error,devices}=await r.json()
   if(!r.ok)throw Error(error)
   el('graph').replaceChildren()
   for(const b of c.spec.buses){
     const a=document.createElement('article'),title=document.createElement('b')
     title.textContent=b.type.toUpperCase()+' · '+b.id
     a.append(title)
     for(const p of c.spec.parts.filter(p=>p.bus===b.id)){
       const d=devices.find(d=>d.id===p.id),row=document.createElement('p'),toggle=document.createElement('button')
       row.textContent=p.driver+' / '+(p.addr??p.cs??p.slot)+(d.pixels!==undefined?' · '+d.pixels+' px':'')
       toggle.textContent=(d.online?'● ':'○ ')+p.id
       toggle.setAttribute('aria-pressed',String(d.online))
       toggle.title=d.online?'断开并自动回放':'恢复并自动回放'
       toggle.onclick=()=>{
         if(el('run').disabled)return
         const steps=config().steps
         steps.push(['disconnect',p.id,d.online])
         el('steps').value=JSON.stringify(steps,null,1)
         run(true)
       }
       a.append(row,toggle)
     }
     el('graph').append(a)
   }
   const out=el('out')
   out.replaceChildren()
   results.forEach((v,i)=>{
     const line=document.createElement(automatic&&i===results.length-1?'strong':'div')
     line.textContent=(i+1)+'   '+v
     out.append(line)
   })
   if(automatic){
     const [,name,off]=c.steps.at(-1)
     statusText('已自动回放 · 第 '+results.length+' 步 · '+name+(off?' 断开':' 恢复')+' → '+results.at(-1))
     for(const node of [el('steps'),out])node.scrollTop=node.scrollHeight
   }else statusText('已回放 '+results.length+' 步 · 每次从初始状态开始')
 }catch(e){
   el('graph').replaceChildren()
   el('out').textContent=e.message
   statusText('回放失败 · '+e.message,true)
 }finally{for(const id of ['run','file','spec','steps'])el(id).disabled=false}
}
el('run').onclick=()=>run()
el('save').onclick=()=>{
 const link=document.createElement('a')
 try{link.href=URL.createObjectURL(new Blob([JSON.stringify(config(),null,2)],{type:'application/json'}))}
 catch(e){statusText('无法导出 · '+e.message,true);return}
 link.download='circuit.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function load(c,name='独立示例 mixed.json'){
 if(!c?.spec||!Array.isArray(c.steps))throw Error('需要 spec 和 steps')
 el('origin').textContent=name
 el('spec').value=JSON.stringify(c.spec,null,2)
 el('steps').value='[\n'+c.steps.map(s=>'  '+JSON.stringify(s)).join(',\n')+'\n]'
 run()
}
el('file').onchange=async e=>{
 try{const file=e.target.files[0];if(file)load(JSON.parse(await file.text()),'独立导入 '+file.name)}catch(err){statusText('导入失败 · '+err.message,true)}finally{e.target.value=''}
}
fetch('/mixed.json').then(r=>r.json()).then(spec=>load({spec,steps:[
 ['i2c','ctrl',80,'0012',0],['i2c','ctrl',80,'00',1],['i2c','aux',80,'00',1],
 ['disconnect','settings',true],['i2c','ctrl',80,'00',1],['disconnect','settings',false],['i2c','ctrl',80,'00',1]
]})).catch(e=>statusText(e.message,true))
