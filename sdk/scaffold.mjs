import {board} from './index.mjs'
import {read} from './base.mjs'
import fs from 'node:fs'
const [source,id,pins,out]=process.argv.slice(2)
if(!out)throw Error('node scaffold.mjs TEMPLATE ID PINS_JSON OUTPUT')
const b=board({...read(source),id,pins:JSON.parse(pins)})
fs.writeFileSync(out,JSON.stringify(b,null,2)+'\n',{flag:'wx'})
