import {mapping,pins} from './bsp.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
import {requireThat as check,sha} from './base.mjs'
import {replay} from '../models/transactions.mjs'

const root=fileURLToPath(new URL('../packs/',import.meta.url))
const local=fileURLToPath(new URL('../.local/packs/',import.meta.url))
const limit=262144
function id(value){
 check(typeof value==='string'&&/^[a-z][a-z0-9-]{1,39}$/.test(value)&&!/^(con|prn|aux|nul|com\d|lpt\d)$/.test(value),'PACK_ID')
 return value
}
function fields(o,allowed){
 check(o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>allowed.includes(k)),'PACK_FIELDS')
}
export function validate(pack){
 fields(pack,['board','spec','steps'])
 const {board:b,spec:s,steps}=pack
 fields(b,['abi','id','title','engine','adapter','project','ready','expect','control','media','bsp'])
 id(b.id)
 check(b.abi===1&&b.engine==='1.6.0','PACK_ABI')
 check(typeof b.title==='string'&&b.title.trim()&&b.title.length<=80,'PACK_TITLE')
 check(['bridge','szp','replay'].includes(b.adapter),'PACK_ADAPTER')
 fields(s,['chip','buses','parts','wiring','layout','lines'])
 check(['esp32c3','esp32c6','esp32s3'].includes(s.chip),'PACK_CHIP')
 check(Array.isArray(s.buses)&&Array.isArray(s.parts)&&s.buses.length>0&&s.parts.length>0,'PACK_SPEC')
 fields(s.wiring,s.buses.map(bus=>bus.id))
 const names=new Set(['constructor','prototype','cpu'])
 for(const item of [...s.buses,...s.parts]){
   check(!names.has(item.id),'PACK_DUPLICATE')
   names.add(item.id)
 }
 for(const bus of s.buses)fields(bus,['id','type'])
 for(const p of s.parts)fields(p,['id','driver','addr','bus','cs','slot','width','height','reset','backlight','sectors','buffered','gap'])
 if(s.layout){
   fields(s.layout,[...names].filter(n=>!['constructor','prototype'].includes(n)))
   for(const pos of Object.values(s.layout))check(Array.isArray(pos)&&pos.length===2&&pos.every(v=>Number.isFinite(v)&&v>=0&&v<=8000),'LAYOUT')
 }
 check(Array.isArray(steps)&&steps.length&&Array.isArray(b.expect)&&steps.length===b.expect.length,'PACK_CASES')
 check(b.adapter==='szp'||!Object.hasOwn(b,'media'),'PACK_MEDIA')
 if(Object.hasOwn(s,'lines'))check(s.lines&&typeof s.lines==='object','LINES')
 if(Object.hasOwn(b,'bsp'))check(b.bsp===1&&b.adapter!=='replay'&&!b.control,'BSP_PROFILE')
 const result=replay(pack)
 const mismatch=result.results.findIndex((v,i)=>v.trim()!==b.expect[i])
 if(mismatch!==-1)throw Object.assign(Error('PACK_ASSERT step '+(mismatch+1)),{completed:mismatch})
 if(b.adapter==='bridge'){
   check(typeof b.ready==='string'&&b.ready.trim()&&b.ready.length<=96&&typeof b.project==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(b.project),'PACK_FIRMWARE')
   check(!b.control&&!result.warnings.length&&!s.buses.some(x=>x.type==='i2s'),'PACK_UNBOUND')
 }else if(b.adapter==='szp'){
   const legacy=!Object.hasOwn(b,'media')
   const base=readPack(builtin('szp-s3'))
   const ref=base.spec
   const fixed=!b.bsp||b.id==='szp-s3'
   if(!legacy){
     const {media}=b
     if(fixed)check(equal(media,base.board.media),'SZP_MEDIA')
     fields(media,['project','i2s','sdmmc'])
     check(media.project===base.board.media.project,'SZP_MEDIA')
     for(const key of ['i2s','sdmmc']){
       const required=Object.keys(base.board.media[key])
       fields(media[key],required)
       check(required.every(k=>Number.isInteger(media[key][k])),'SZP_MEDIA')
     }
     const l=s.lines
     check(!b.control&&l?.select?.expander==='io'&&l.amp?.expander==='io'&&
       Number.isInteger(l.backlight?.gpio)&&![l.select.bit,l.amp.bit].includes(2)&&
       (!fixed||equal(l,ref.lines)),'SZP_WIRING')
   }
   check(s.chip==='esp32s3'&&b.project==='tilt_panel'&&!b.ready&&
     (!fixed||equal(s.wiring,ref.wiring))&&
     (!legacy||(!s.lines&&equal(b.control,{cs:['io',0],bl:42,activeLow:true}))),'SZP_WIRING')
   if(legacy)check(equal(s.wiring,ref.wiring),'SZP_WIRING')
   const parts=ref.parts.filter(p=>!legacy||p.id!=='touch')
   check(s.buses.length===2&&s.parts.length===parts.length&&parts.every(p=>{
     const actual=s.parts.find(q=>p.id===q.id)
     return equal(actual,!fixed&&p.addr?{...p,addr:actual?.addr}:p)
   }),'SZP_PARTS')
   const io=pins(pack),values=Object.values(io)
   check(values.length===(legacy?6:14)&&Number.isInteger(io.dc)&&values.every(v=>Number.isInteger(v)&&v>0&&v<=48&&(v<22||v>25)&&v!==46),'SZP_GPIO')
   check(new Set(values).size===values.length,'GPIO_CONFLICT')
   const {select,backlight}=s.lines||ref.lines
   result.warnings=['SPI3 CS = PCA9557 IO'+select.bit+' · BL = GPIO'+io.bl+' (active '+(backlight.activeLow?'low':'high')+')']
 }else{
   check(!b.control&&!b.project&&!b.ready,'PACK_REPLAY_ONLY')
   result.warnings.unshift('仅事务回放')
 }
 if(b.bsp)mapping(pack)
 return result
}
export function readPack(file){
 const stat=fs.lstatSync(file)
 if(stat.isDirectory())file=path.join(file,'board.json')
 const info=fs.lstatSync(file)
 check(info.isFile()&&info.size<=limit,'PACK_FILE')
 return JSON.parse(fs.readFileSync(file,'utf8'))
}
export function loadPack(file){
 const pack=readPack(file)
 validate(pack)
 return pack
}
const builtin=k=>path.join(root,id(k),'board.json')
const installed=k=>path.join(local,id(k)+'.json')
export function selectPack(k){
 const file=builtin(k)
 const pack=loadPack(fs.existsSync(file)?file:installed(k))
 check(pack.board.id===k,'PACK_ID_MISMATCH')
 return pack
}
export function listPacks(){
 const ids=fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name)
 if(fs.existsSync(local))ids.push(...fs.readdirSync(local).filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5)))
 return ids.sort().map(k=>{
   const p=selectPack(k)
   return {id:k,title:p.board.title,chip:p.spec.chip,adapter:p.board.adapter,source:fs.existsSync(builtin(k))?'builtin':'local',digest:sha(JSON.stringify(p))}
 })
}
export function savePack(pack,file){
 validate(pack)
 const data=JSON.stringify(pack,null,2)+'\n'
 check(Buffer.byteLength(data)<=limit,'PACK_SIZE')
 fs.writeFileSync(file,data,{flag:'wx'})
}
export function installPack(pack){
 const k=pack.board.id
 check(!fs.existsSync(builtin(k)),'PACK_RESERVED')
 fs.mkdirSync(local,{recursive:true})
 savePack(pack,installed(k))
}
export function removePack(k){
 check(!fs.existsSync(builtin(k)),'PACK_RESERVED')
 const file=installed(k)
 check(fs.lstatSync(file).isFile(),'PACK_FILE')
 fs.unlinkSync(file)
}
