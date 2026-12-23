const fs=require('node:fs')
const path=require('node:path')
function register(api,context){
 const tasks=require('../../.vscode/tasks.json').tasks
 for(const [i,id] of ['start','build','watch','server','attach'].entries()){
   context.subscriptions.push(api.commands.registerCommand('espvex.'+id,()=>{
     const folders=api.workspace.workspaceFolders
     if(!api.workspace.isTrusted||folders?.length!==1)throw Error('Open one trusted EspVex checkout')
     const folder=folders[0],cwd=folder.uri.fsPath
     if(fs.realpathSync(cwd)!==fs.realpathSync(path.resolve(__dirname,'../..')))throw Error('Wrong checkout')
     let task=tasks[i]
     if(id==='attach'){
       const {current}=JSON.parse(fs.readFileSync(path.join(cwd,'.local','active.json'),'utf8'))
       if(current.chip!=='esp32c3'||!(/^[a-f0-9]{64}$/.test(current.elfHash))||
          current.elf!==path.join(cwd,'.local','symbols',current.elfHash+'.elf'))throw Error('Expected C3 symbols')
       task={label:'Attach C3',command:'riscv32-esp-elf-gdb',args:['-nx','-iex','set auto-load off',current.elf,'-ex','target remote 127.0.0.1:43331']}
     }
     const exec=new api.ProcessExecution(task.command,task.args,{cwd})
     return api.tasks.executeTask(new api.Task({type:'espvex',id},folder,task.label,'EspVex',exec))
   }))
 }
}
exports.register=register
exports.activate=context=>{
 const api=require('vscode')
 register(api,context)
 const stops=new api.EventEmitter()
 context.subscriptions.push(stops)
 context.subscriptions.push(api.debug.registerDebugAdapterDescriptorFactory('espvex',{
   async createDebugAdapterDescriptor(session){
     if(!api.workspace.isTrusted||fs.realpathSync(session.workspaceFolder.uri.fsPath)!==fs.realpathSync(path.resolve(__dirname,'../..')))throw Error('Open a trusted EspVex checkout')
     const {Native}=await import('../../tools/native.mjs')
     const out=new api.EventEmitter()
     const adapter=new Native(message=>{
       if(process.env.ESPVEX_DAP_TRACE==='1')console.log('DAP response',message.event||message.command,message.success,JSON.stringify(message.body?.breakpoints),message.message)
       out.fire(message)
       if(message.event==='stopped')stops.fire({session,reason:message.body.reason})
     })
     adapter.onDidSendMessage=out.event
     return new api.DebugAdapterInlineImplementation(adapter)
   }
 }))
 return {onDidStop:stops.event}
}
