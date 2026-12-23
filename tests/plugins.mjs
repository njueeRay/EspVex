import assert from 'node:assert/strict'
import fs from 'node:fs'
import {sha} from '../sdk/base.mjs'
import {plugins,install,remove} from '../models/plugins.mjs'
import {replay} from '../models/transactions.mjs'
const raw=fs.readFileSync('plugins/thermometer.json')
fs.mkdirSync('.local',{recursive:true})
const dir=fs.mkdtempSync('.local/plugin-test-')
try{
 const spec={buses:[{id:'aux',type:'i2c'}],parts:[{bus:'aux',id:'temp',driver:'virtual.temp',addr:72}]}
 const steps=[['i2c','aux',72,'0000006332',0],['i2c','aux',72,'00',4]]
 assert.throws(()=>install(raw,'bad',dir),/DIGEST/)
 const script=Buffer.from(JSON.stringify({...JSON.parse(raw),code:'not allowed'}))
 assert.throws(()=>install(script,sha(script),dir),/FIELDS/)
 const id=install(raw,sha(raw),dir)
 assert.throws(()=>install(raw,sha(raw),dir),/EEXIST/)
 assert.equal(replay({spec,steps},plugins(dir).library).results[1],'ACK 19006332')
 assert.throws(()=>remove('../outside',dir),/PLUGIN_ID/)
 const path=dir+'/'+id+'.json'
 fs.writeFileSync(path,JSON.stringify({...JSON.parse(fs.readFileSync(path)),digest:'corrupt'}))
 assert.throws(()=>plugins(dir),/DIGEST/)
 remove(id,dir)
 assert.equal(plugins(dir).list.length,0)
 console.log('PLUGIN PASS')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
