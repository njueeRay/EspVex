import fs from 'node:fs'
import {sha} from '../sdk/base.mjs'
import {compareTx} from '../sdk/tx-trace.mjs'

const [boardApp,boardLog,guestApp,guestLog]=process.argv.slice(2)
function capture(app,file){
 const data=fs.readFileSync(app)
 if(!data.length)throw Error('EMPTY_IMAGE')
 return {digest:sha(data),log:fs.readFileSync(file,'utf8')}
}
console.log(JSON.stringify(compareTx(capture(boardApp,boardLog),capture(guestApp,guestLog))))
