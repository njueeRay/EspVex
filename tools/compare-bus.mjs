import assert from 'node:assert/strict'
import {read,sha} from '../sdk/base.mjs'
import {baselineEngine} from '../sdk/engines.mjs'
import {bundle} from '../sdk/projects.mjs'
import {bridge} from '../models/bridge.mjs'
import {Image} from '../drivers/cosim.mjs'

const [build,...dirs]=process.argv.slice(2)
assert.equal(dirs.length,2)
const {bin,manifest}=bundle(build)
const {chip}=manifest
const engines=await Promise.all(dirs.map(baselineEngine))
assert.notEqual(engines[0].version,engines[1].version)

function run(baseline){
 const spec=read('models/mixed.json')
 spec.chip=chip
 spec.parts.push({id:'imu',driver:'qmi8658a',bus:'ctrl',addr:106})
 spec.wiring.display={mosi:4,clk:5,cs:6,dc:7}
 const {fabric,controller,b}=bridge(spec,manifest)
 const rows=[],times=[]
 const start=performance.now()
 const record=row=>{rows.push(row);times.push(image.us)}
 const send=controller.i2c
 controller.i2c=(addr,w,n)=>{
   const reject=w.length===1&&w[0]===7
   const ans=reject?{ack:false}:send(addr,w,n)
   record(['i2c',addr,[...w],n,ans.ack,[...ans.data||[]]])
   return ans
 }
 const panel=controller.panel
 controller.panel={transfer(dc,data,keep){
   record(['spi',dc,[...data]])
   panel.transfer(dc,data,keep)
 }}
 const image=new Image({b,f:{ready:'BUS done'},bin,controller,baseline})
 try{
   const begin=image.us
   image.boot()
   const reply=image.log.match(/BUS reply (-?\d+)/)?.[1]
   console.log(JSON.stringify({chip,digest:sha(bin),version:baseline.version,rows,reply,times,begin,end:image.us,ms:performance.now()-start}))
   assert.match(image.log,/EEPROM read 5a/)
   assert.match(image.log,/IMU id 05/)
   assert.equal(reply,'259','unexpected NACK status')
   assert.deepEqual(rows,[
     ['i2c',80,[3,90],0,true,[]],
     ['i2c',80,[3],1,true,[90]],
     ['i2c',80,[7],0,false,[]],
     ['i2c',106,[0],1,true,[5]],
     ['spi',false,[17]]
   ])
   assert.equal(fabric.i2c('ctrl',80,[3],1).data[0],90)
   assert.equal(fabric.i2c('aux',80,[3],1).data[0],255)
   assert(image.us>begin)
   const clocks=[begin,...times,image.us]
   assert(clocks.every((t,i)=>!i||t>=clocks[i-1]))
   return {rows,reply}
 }catch(error){console.error(image.log.slice(-700),rows);throw error}
 finally{image.close()}
}
assert.deepEqual(...engines.map(run))
console.log('BUS PASS',chip)
