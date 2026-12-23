import assert from 'node:assert/strict'
import {Image} from '../drivers/cosim.mjs'
import {assemble} from '../sdk/firmware.mjs'

const bin=assemble(process.argv[2])
const image=new Image({b:{chip:'esp32c6',pins:{},parts:[]},f:{schema:2},bin})
try{
  const transfers=[]
  image.onParallel=data=>transfers.push([...data])
  image.until(()=>image.log.includes('TX complete'),2000000)
  assert.deepEqual(transfers,[1,2,3].map(i=>[i,60,85,129]))
  for(const n of [1,2,3])assert(image.log.includes('TX '+n+' callback '+n))
  console.log('PASS C6 DMA and three interrupt callbacks')
}finally{image.close()}
