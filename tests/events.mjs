import {sourceDurations} from '../web/events.mjs'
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

import {inputQueue,readCapture,summary} from '../web/events.mjs'
const q=inputQueue()
for(let i=0;i<200;i++)q.push('EV2 '+i+' 900 IMU '+i,i)
assert.equal(q.stats.merged,199)
q.push('EV2 201 901 KEY press',201)
q.push('EV2 201 901 KEY press',202)
assert.equal(q.stats.gaps,1)
assert.equal(q.stats.rejected,1)
assert.equal(q.pending.shift().event.x,199)
assert.equal(q.pending.shift().event.sourceUs,901)
for(let i=0;i<32;i++)q.push('EV1 TOUCH '+i+' 0',i)
assert.throws(()=>q.push('EV1 KEY prev',34),/EVENT_OVERFLOW/)
assert.deepEqual(q.pending.map(x=>x.event.point[0]),Array.from({length:32},(_,i)=>i))
q.cancel()
assert.equal(q.stats.cancelled,32)
assert.equal(q.pending.length,0)
const identity={board:'b',firmware:'f'},line='EV1 IMU 1'
const capture=JSON.stringify({...identity,schema:2,rows:[{line}]})
assert.deepEqual(readCapture(capture,identity),[line])
for(const field of ['board','firmware'])assert.throws(()=>readCapture(capture,{...identity,[field]:'x'}),/IDENTITY/)
assert.throws(()=>readCapture('../file',identity),/FORMAT/)
assert.equal(readCapture((line+'\n').repeat(256),identity).length,256)
assert.throws(()=>readCapture((line+'\n').repeat(257),identity),/FORMAT/)
assert.deepEqual(summary(Array.from({length:100},(_,i)=>({receivedMs:1,displayMs:i+2}))),{p50:50,p95:95,max:100})
for(const [x,y,u,v] of [[239,0,0,0],[239,319,319,0],[0,319,319,239],[0,0,0,239],[119,160,160,120]])
 assert.deepEqual(routeEvent('EV2 1 42 TOUCH '+x+' '+y,media),['press',[u,v]])
assert.equal(parseEvent('EV2 0 0 TOUCH 240 0'),undefined)
assert.equal(parseEvent('EV2 0 0 TOUCH 0 320'),undefined)
console.log('INPUT METRICS PASS')

import {compare} from '../tools/card-diff.mjs'
import {seed} from '../models/fat.mjs'
const image=seed(),before=Buffer.from(image)
assert(compare(image,'KEEP.TXT',Buffer.from('protected')).equal)
assert(!compare(image,'KEEP.TXT',Buffer.from('changed')).equal)
assert.throws(()=>compare(image,'../X',Buffer.alloc(0)),/NAME/)
assert(image.equals(before))
console.log('CARD SNAPSHOT PASS')

import {waitForPort} from '../web/events.mjs'
const session={session:true}
assert.deepEqual(routeEvent('EV2 1 250 KEY down',session),['down'])
assert.deepEqual(routeEvent('EV2 2 500 KEY up',session),['up'])
assert.deepEqual(routeEvent('EV2 3 600 TOUCH 0 319',session),['contact',[319,239]])
assert.throws(()=>routeEvent('EV1 KEY down',tilt),/UNSUPPORTED/)
const serial=new EventTarget(),selected={},other={}
const controller=new AbortController()
for(let i=0;i<10;i++){
 const ready=waitForPort(serial,selected,controller.signal,100)
 const connect=target=>serial.dispatchEvent(Object.defineProperty(new Event('connect'),'target',{value:target}))
 let resumed=false
 ready.then(ok=>{resumed=ok})
 connect(other)
 await Promise.resolve()
 assert(!resumed)
 connect(selected)
 assert(await ready)
}
assert.equal(await waitForPort(serial,other,controller.signal,1),false)
const wait=waitForPort(serial,selected,controller.signal)
controller.abort()
assert.equal(await wait,false)
const sequence=inputQueue()
sequence.push('EV2 9 200 IMU 9',0)
sequence.pending.shift()
sequence.boundary()
sequence.push('EV2 0 100 IMU 2',1)
assert.equal(sequence.stats.rejected,0)
console.log('SESSION INPUT PASS')
import {rotate,axes} from '../models/coordinates.mjs'
for(let turn=0;turn<4;turn++){
 for(const p of [[0,0],[319,0],[319,239],[0,239],[160,120],...Array.from({length:320},(_,x)=>[x,Math.floor(x*0.75)])]){
   const q=rotate(p,320,240,turn)
   assert.deepEqual(rotate(q,turn%2?240:320,turn%2?320:240,(4-turn)%4),p)
 }
}
assert.deepEqual(axes([1,-32768,3],[-2,3,-1]),[32767,3,-1])
assert.throws(()=>axes([1,2,3],[1,1,2]))
assert.deepEqual(routeEvent('EV3 1 0 ACCEL -32768 10 8192',session),['axes',[-32768,10,8192]])
for(const phase of ['down','move'])
 assert.deepEqual(routeEvent('EV3 2 100 TOUCH '+phase+' 119 160',session),['contact',[160,120]])
for(const phase of ['up','cancel'])
 assert.deepEqual(routeEvent('EV3 3 200 TOUCH '+phase,session),['release'])
for(const body of ['ACCEL 0 0 32768','TOUCH down 240 0','TOUCH move 0 320','KEY press'])
 assert.equal(parseEvent('EV3 1 10 '+body),undefined)
assert.throws(()=>routeEvent('EV3 2 100 TOUCH down 119 160',media))
console.log('NATIVE INPUT PASS')
const two=['EV3 1 100 TOUCH down 1 2','EV3 2 100100 TOUCH up']
assert.deepEqual(sourceDurations(two),[100000,50000])
assert.throws(()=>sourceDurations(two.reverse()),/EVENT_DURATION/)
assert.throws(()=>sourceDurations(['EV1 IMU 2']),/EVENT_DURATION/)
