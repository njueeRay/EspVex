import {read,requireThat as check,chips} from './base.mjs'
export function catalog(spec){
 check(spec.schema===1&&spec.engine==='1.6.0'&&spec.idf==='5.4.2'&&Array.isArray(spec.examples),'CATALOG_VERSION')
 const map=new Map()
 for(const item of spec.examples){
   const {id,chip,project,dir,title,mode,driver,pass}=item
   check([id,chip,project,dir,title,mode,driver,pass].every(s=>typeof s==='string'&&s.trim()),'EXAMPLE_FIELDS')
   check(/^[a-z][a-z0-9-]*$/.test(id)&&!map.has(id)&&Object.hasOwn(chips,chip),'EXAMPLE_ID')
   check(/^example(s\/[a-z]+)?$/.test(dir)&&/^[a-z_]+$/.test(project)&&title&&pass,'EXAMPLE_SOURCE')
   check(mode==='web'?['edge.direct','szp.tilt','media.demo'].includes(driver):mode==='console'&&['slot','loop'].includes(driver),'EXAMPLE_DRIVER')
   map.set(id,Object.freeze({...item}))
 }
 return map
}
export const registry=read(new URL('./examples.json',import.meta.url))
export const examples=catalog(registry)
