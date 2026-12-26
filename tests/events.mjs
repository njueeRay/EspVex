import assert from 'node:assert/strict'
import {parseEvent,routeEvent} from '../web/events.mjs'

const tilt={id:'szp.tilt'},media={id:'media.demo',touch:true,stage:'ready'}
for(const raw of [null,{},0,'EV1 IMU 32768','EV1 IMU -32769','EV1 IMU 1.2','EV1 KEY reboot',
 'EV1 TOUCH 320 0','EV1 TOUCH 0 240','EV1 TOUCH -1 0','x'.repeat(100),'EV1 IMU 0;reset']){
 assert.equal(parseEvent(raw),undefined)
}
for(const x of [-32768,0,32767])assert.deepEqual(routeEvent('EV1 IMU '+x,tilt),['sample',x])
assert.deepEqual(routeEvent('TILT FRAME 18 -6000 2',tilt),['sample',-6000])
assert.deepEqual(routeEvent('EV1 TOUCH 319 239',media),['press',[319,239]])
assert.deepEqual(routeEvent('EV1 KEY press',{...media,stage:'saved'}),['next'])
assert.throws(()=>routeEvent('EV1 CARD_REPLACE',tilt),/EVENT_UNSUPPORTED/)
assert.throws(()=>routeEvent('EV1 TOUCH 0 0',{...media,touch:false}),/EVENT_UNSUPPORTED/)
console.log('EVENTS PASS')
