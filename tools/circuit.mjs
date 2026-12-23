import {read} from '../sdk/base.mjs'
import {bundle} from '../sdk/projects.mjs'
import {bridge} from '../models/bridge.mjs'
import {Image} from '../drivers/cosim.mjs'
import {plugins} from '../models/plugins.mjs'
const [file,dir,ready]=process.argv.slice(2)
if(!ready?.trim())throw Error('node tools/circuit.mjs <design.json> <build> <UART marker>')
const design=read(file)
const {bin,manifest}=bundle(dir)
const {controller,b}=bridge(design.spec||design,manifest,plugins().library)
const image=new Image({b,controller,bin,f:{ready}})
try{
 image.boot()
 console.log(image.log.slice(-500),image.bus)
}finally{image.close()}
