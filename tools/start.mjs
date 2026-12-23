import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const source=resolve(process.argv[2]||fileURLToPath(new URL('../example',import.meta.url)))
const factor=process.argv[3]
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
process.argv.length=2
if(process.env.ESPVEX_ARCHIVE)process.argv.push(process.env.ESPVEX_ARCHIVE)
await import('./install.mjs')
process.argv.length=2
process.argv.push('build',source)
if(factor)process.argv.push(factor)
await import('./project.mjs')
await import('../serve.mjs')
