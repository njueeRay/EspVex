// Inventory the staged offline payload before creating the archive.
// Generated manifests and the installer wrapper are outside the payload.
import {createHash,randomUUID} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const root=process.argv[2]
const name='EspVex-'+process.platform+'-'+process.arch
const file=path.join(root,'SBOM.spdx.json')
const version=fs.readFileSync(new URL('../VERSION',import.meta.url),'utf8').trim()
const runtime=process.platform==='win32'?'node.exe':'node'
const digest=(data,algorithm)=>createHash(algorithm).update(data).digest('hex')
const checksums=data=>['SHA1','SHA256'].map(algorithm=>({algorithm,checksumValue:digest(data,algorithm)}))
const files=[],packages=[],relationships=[]
const relate=(spdxElementId,relationshipType,relatedSpdxElement)=>relationships.push({spdxElementId,relationshipType,relatedSpdxElement})
const app='SPDXRef-App',node='SPDXRef-Node'
relate('SPDXRef-DOCUMENT','DESCRIBES',app)
relate(app,'DEPENDS_ON',node)
const sums={[app]:[],[node]:[]}
for(const rel of fs.readdirSync(root,{recursive:true}).sort()){
  const p=path.join(root,rel),stat=fs.lstatSync(p)
  if(stat.isDirectory())continue
  assert(stat.isFile())
  const id='SPDXRef-File-'+files.length
  const data=fs.readFileSync(p)
  const owner=rel===runtime||rel==='NODE-LICENSE.txt'?node:app
  if(rel===runtime)assert.equal(digest(data,'sha256'),digest(fs.readFileSync(process.execPath),'sha256'))
  const hashes=checksums(data)
  sums[owner].push(hashes[0].checksumValue)
  files.push({SPDXID:id,fileName:'./'+rel.split(path.sep).join('/'),checksums:hashes,
    licenseConcluded:'NOASSERTION',copyrightText:'NOASSERTION',licenseInfoInFiles:['NOASSERTION']})
  relate(owner,'CONTAINS',id)
}
assert.equal(sums[node].length,2)
for(const id of [app,node]){
  packages.push({SPDXID:id,name:id===app?name:'Node.js',versionInfo:id===app?version:process.versions.node,
    downloadLocation:'NOASSERTION',licenseDeclared:id===app?'MIT':'NOASSERTION',licenseConcluded:'NOASSERTION',
    copyrightText:'NOASSERTION',filesAnalyzed:true,licenseInfoFromFiles:['NOASSERTION'],
    packageVerificationCode:{packageVerificationCodeValue:digest(sums[id].sort().join(''),'sha1')}})
}
for(const [component,versionInfo] of Object.entries(process.versions)){
  if(['node','modules','napi','unicode','tz'].includes(component))continue
  const id='SPDXRef-Lib-'+packages.length
  packages.push({SPDXID:id,name:component,versionInfo,downloadLocation:'NOASSERTION',filesAnalyzed:false,
    licenseDeclared:'NOASSERTION',licenseConcluded:'NOASSERTION',copyrightText:'NOASSERTION'})
  relate(node,'CONTAINS',id)
}
const doc={spdxVersion:'SPDX-2.3',dataLicense:'CC0-1.0',SPDXID:'SPDXRef-DOCUMENT',name,
  documentNamespace:'https://github.com/njueeRay/EspVex/spdx/'+randomUUID(),
  creationInfo:{creators:['Tool: EspVex-'+version],created:new Date().toISOString().slice(0,19)+'Z'},
  packages,files,relationships}
fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n',{flag:'wx'})
