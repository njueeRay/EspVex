import fs from 'node:fs'
import {files} from '../models/fat.mjs'
import {requireThat as check,sha} from '../sdk/base.mjs'

// Compare an explicit offline copy. Never enumerate directories or open raw devices.
function snapshot(path){
 const stat=fs.lstatSync(path)
 check(stat.isFile()&&stat.size<=8388608,'SNAPSHOT_FILE')
 return fs.readFileSync(path)
}
export function compare(image,key,copy){
 check(image.length===8388608&&image.readUInt16LE(11)===512&&image[13]===1&&
   image.readUInt16LE(14)===1&&image[16]===2&&image.readUInt16LE(17)===512&&
   image.readUInt16LE(19)===16384&&image.readUInt16LE(22)===64&&image.readUInt16LE(510)===43605,'SNAPSHOT_LAYOUT')
 const match=/^([A-Z0-9_-]{1,8})[.]([A-Z0-9_-]{1,3})$/.exec(key)
 check(match,'SNAPSHOT_NAME')
 const expected=files(image)[match[1].padEnd(8)+match[2].padEnd(3)]
 check(expected,'SNAPSHOT_MISSING')
 return {equal:expected.equals(copy),bytes:expected.length,virtual:sha(expected),copy:sha(copy)}
}
export function cardDiff(args){
 check(args.length===3,'SNAPSHOT_ARGS')
 const result=compare(snapshot(args[0]),args[1],snapshot(args[2]))
 console.log(JSON.stringify(result))
 if(!result.equal)process.exitCode=1
}
