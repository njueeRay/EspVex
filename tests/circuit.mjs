import assert from 'node:assert/strict'
import {read} from '../sdk/base.mjs'
import {bridge} from '../models/bridge.mjs'
import {bundle} from '../sdk/projects.mjs'
import {Image} from '../drivers/cosim.mjs'
const {bin,manifest}=bundle(process.argv[2])
assert.equal(manifest.chip,process.argv[3])
const spec=read('models/mixed.json')
spec.chip=manifest.chip
spec.parts.push({id:'imu',driver:'qmi8658a',bus:'ctrl',addr:106})
const {fabric,controller,b}=bridge(spec,manifest)
const image=new Image({b,f:{ready:'EEPROM read 5a'},bin,controller})
try{
 image.boot()
 assert.equal(fabric.i2c('ctrl',80,[3],1).data[0],90)
 assert.equal(fabric.i2c('aux',80,[3],1).data[0],255)
 console.log('CIRCUIT PASS',manifest.chip,image.bus)
}catch(e){console.error(image.log.slice(-500),image.bus);throw e}
finally{image.close()}
