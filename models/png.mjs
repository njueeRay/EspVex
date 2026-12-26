import {deflateSync,crc32} from 'node:zlib'
export {png}
function word(v){const b=Buffer.alloc(4);b.writeUInt32BE(v);return b}
function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([word(data.length),body,word(crc32(body))])
}
function png(b,height=172){
  if(![172,240].includes(height)||b.length!==640*height)throw Error('PANEL_SIZE')
  const rows=Buffer.alloc(961*height)
  for(let i=0;i<320*height;i++){
    const v=b.readUInt16BE(i*2),j=3*i+Math.floor(i/320)+1
    rows[j]=Math.round((v>>11)*255/31)
    rows[j+1]=Math.round(((v>>5)&63)*255/63)
    rows[j+2]=Math.round((v&31)*255/31)
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(320),word(height),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(rows,{level:1})),chunk('IEND',Buffer.alloc(0))])
}
