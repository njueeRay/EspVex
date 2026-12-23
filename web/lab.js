const el=id=>document.getElementById(id)
const config=()=>({spec:JSON.parse(el('spec').value),steps:JSON.parse(el('steps').value)})
async function run(){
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
       toggle.onclick=()=>{
         const steps=config().steps
         steps.push(['disconnect',p.id,d.online])
         el('steps').value=JSON.stringify(steps,null,1)
         run()
       }
       a.append(row,toggle)
     }
     el('graph').append(a)
   }
   el('out').textContent=results.map((v,i)=>(i+1)+'   '+v).join('\n')
 }catch(e){el('out').textContent=e.message}
}
el('run').onclick=run
el('save').onclick=()=>{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(config(),null,2)],{type:'application/json'}))
 link.download='circuit.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function load(c){
 el('spec').value=JSON.stringify(c.spec,null,2)
 el('steps').value='[\n'+c.steps.map(s=>'  '+JSON.stringify(s)).join(',\n')+'\n]'
 run()
}
el('file').onchange=async e=>{
 try{load(JSON.parse(await e.target.files[0].text()))}catch(err){el('out').textContent=err.message}
}
fetch('/mixed.json').then(r=>r.json()).then(spec=>load({spec,steps:[
 ['i2c','ctrl',80,'0012',0],['i2c','ctrl',80,'00',1],['i2c','aux',80,'00',1],
 ['disconnect','settings',true],['i2c','ctrl',80,'00',1],['disconnect','settings',false],['i2c','ctrl',80,'00',1]
]}))
