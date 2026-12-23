import fs from 'node:fs'
import {plugins,install,remove} from '../models/plugins.mjs'
const [op='list',file,digest]=process.argv.slice(2)
if(op==='install')install(fs.readFileSync(file),digest?.toLowerCase())
else if(op==='remove')remove(file)
else if(op!=='list')throw Error('install <file> <sha256> | list | remove virtual.id')
console.log(JSON.stringify(plugins().list,null,2))
