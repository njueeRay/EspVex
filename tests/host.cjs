const vscode=require('vscode')
const assert=require('node:assert/strict')
exports.run=async()=>{
 console.log('HOST starting')
 await vscode.extensions.getExtension('espvex.espvex').activate()
 console.log('HOST activated')
 const folder=vscode.workspace.workspaceFolders[0]
 const uri=vscode.Uri.joinPath(folder.uri,'example/main/edge.c')
 const bp=new vscode.SourceBreakpoint(new vscode.Location(uri,new vscode.Position(15,0)))
 const debug=vscode.debug
 let notify,session
 const trace=debug.registerDebugAdapterTrackerFactory('espvex',{
   createDebugAdapter(s){
     session=s
     return {onDidSendMessage(m){
       console.log('HOST',m.event||m.command,m.success,m.body?.reason,m.body?.breakpoints)
       if(m.event==='stopped')notify(m.body.reason)
       if(m.success===false)console.error(m.command,m.message)
     }}
   }
 })
 const stop=()=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('No DAP stop in 45s')),45000)
   notify=reason=>{clearTimeout(timer);resolve(reason)}
 })
 try{
   debug.addBreakpoints([bp])
   const first=stop()
   assert(await debug.startDebugging(folder,{type:'espvex',name:'G9',request:'launch',sourcePrefix:'/project'}))
   assert.equal(await first,'breakpoint')
   const frame=async()=>(await session.customRequest('stackTrace',{threadId:1})).stackFrames[0]
   const before=await frame()
   assert.equal(before.line,16)
   const vars=await session.customRequest('variables',{variablesReference:1})
   assert.equal(vars.variables[0].value,before.instructionPointerReference)
   const second=stop()
   await session.customRequest('stepIn',{threadId:1,granularity:'instruction'})
   assert.equal(await second,'step')
   const after=await frame()
   assert.notEqual(before.instructionPointerReference,after.instructionPointerReference)
   console.log('HOST PASS',before.source.path,before.line,before.instructionPointerReference,after.instructionPointerReference)
 }finally{
   if(session)await debug.stopDebugging(session)
   debug.removeBreakpoints([bp])
   trace.dispose()
 }
}
