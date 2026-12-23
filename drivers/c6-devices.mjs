import {MmioBus} from '../sdk/mmio.mjs'
import {ParlioTx} from '../models/parlio.mjs'

export const c6=Object.freeze({tx:0x60015000,gdma:0x60080000,sram:0x40800000,bytes:524288,irq:63})
export function c6Devices(sink){
  const tx=new ParlioTx(sink)
  const bus=new MmioBus()
    .map({abi:1,id:'parlio',base:c6.tx,size:1024,irq:c6.irq,device:tx})
    .map({abi:1,id:'gdma',base:c6.gdma,size:1024,observe:true,
      device:{write(offset,v){tx.dma(offset,v)}}})
  return {tx,bus}
}
