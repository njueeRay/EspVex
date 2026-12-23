import {board} from './index.mjs'
import {requireThat as check} from './base.mjs'

export function wiring(value){
 const b=board(value)
 check(/^user\.[a-z][a-z0-9-]{0,17}$/.test(b.id),'BOARD_NAME')
 if(b.driver==='gpio'){
   check(b.chip==='esp32c3'&&b.pins.led===6&&[4,5].includes(b.pins.a)&&[4,5].includes(b.pins.b)&&Object.keys(b.pins).length===3,'EDGE_WIRING')
   check(b.capabilities.join(',')==='gpio,uart','EDGE_CAPABILITIES')
 }else{
   check(b.driver==='serial'&&Object.keys(b.pins).join(',')==='button'&&b.capabilities.join(',')==='uart','SERIAL_WIRING')
 }
 return b
}
