import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import host from '../editors/vscode/extension.cjs'
const commands=new Map(),subscriptions=[]
const api={
 workspace:{workspaceFolders:[{uri:{fsPath:process.cwd()}}],isTrusted:false},
 commands:{registerCommand:(key,fn)=>commands.set(key,fn)},
 tasks:{executeTask:t=>t},
 ProcessExecution:class{constructor(command,args){Object.assign(this,{command,args})}},
 Task:class{constructor(def,folder,label,src,exec){this.exec=exec}}
}
host.register(api,{subscriptions})
const manifest=JSON.parse(readFileSync('editors/vscode/package.json'))
assert.deepEqual([...commands.keys()],manifest.contributes.commands.map(c=>c.command))
assert.throws(commands.get('espvex.start'),/trusted/)
api.workspace.isTrusted=true
for(const [key,script] of Object.entries({start:'start',build:'project',watch:'project',server:'gdb'})){
 const {exec}=commands.get('espvex.'+key)()
 assert.equal(exec.command,'node')
 assert(exec.args.includes('tools/'+script+'.mjs'))
 if(script==='project')assert.equal(exec.args[1],key)
}
console.log('VS Code command adapter OK')
