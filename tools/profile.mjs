import {subscribe} from 'node:diagnostics_channel'
const groups=new Map()
subscribe('espvex.execution',({chip,guestUs,wallMs,cpuMs})=>{
 const row=groups.get(chip)??{chip,calls:0,guestUs:0,wallMs:0,cpuMs:0,maxMs:0}
 row.calls++
 row.guestUs+=guestUs
 row.wallMs+=wallMs
 row.cpuMs+=cpuMs
 row.maxMs=Math.max(row.maxMs,wallMs)
 groups.set(chip,row)
})
process.once('exit',()=>{
 for(const row of groups.values())console.error('ESPVEX_PROFILE',JSON.stringify(row))
})
