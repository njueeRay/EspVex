import fs from 'node:fs'
import {createHash} from 'node:crypto'
export const chips={esp32s3:{id:9,max:48},esp32c6:{id:13,max:30},esp32c3:{id:5,max:21}}
export const sha=b=>createHash('sha256').update(b).digest('hex')
export const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
export function requireThat(ok,code){if(!ok)throw Error(code)}
