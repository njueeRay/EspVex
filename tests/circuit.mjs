import assert from 'node:assert/strict'
import {read} from '../sdk/base.mjs'
import {Fabric} from '../models/fabric.mjs'
import {bundle} from '../sdk/projects.mjs'
import {Image} from '../drivers/cosim.mjs'
const {bin,manifest}=bundle(process.argv[2])
assert.equal(manifest.chip,'esp32s3')
const fabric=new Fabric(read('models/mixed.json'))
const controller=fabric.controller('ctrl')
const image=new Image({b:{chip:manifest.chip,parts:[],pins:{scl:9,sda:8}},f:{ready:'EEPROM read 5a'},bin,controller})
try{
 image.boot()
 assert.equal(fabric.i2c('ctrl',80,[3],1).data[0],90)
 assert.equal(fabric.i2c('aux',80,[3],1).data[0],255)
 console.log('CIRCUIT PASS',image.bus)
}catch(e){console.error(image.log.slice(-500),image.bus);throw e}
finally{image.close()}
