// 电平和器件寄存器独立于应用，未知设备不应答。
export class PCA9557 {
  constructor(){this.level=255;this.reset()}
  reset(){this.reg=[0,0,240,255];this.ptr=0}
  driving(bit){return !(this.reg[3]&(1<<bit))}
  pins(){
    const [,lat,,dir]=this.reg
    return ((this.level&dir)|(lat&~dir&254)|(lat&this.level&1))&255
  }
  transaction(w,len=0){
    if(w.length){
      this.ptr=w[0]&3
      if(this.ptr)for(const v of w.slice(1))this.reg[this.ptr]=v
    }
    const data=this.ptr?this.reg[this.ptr]:this.pins()^(this.reg[2]&this.reg[3])
    return new Uint8Array(len).fill(data)
  }
}
export class Panel {
  constructor(spec){
    this.spec=spec
    this.frame=Buffer.alloc(spec.width*spec.height*2)
    this.pixels=this.errors=0
    this.commands=[]
    this.op=-1
  }
  control(rst,bl){
    this.reset=!rst;this.bl=bl
    if(!rst){
      this.held=false
      this.x0=this.y0=this.x1=this.y1=undefined
      this.awake=this.on=this.rgb=this.landscape=false
      this.op=-1
      this.col=this.row=this.held=false;this.frame.fill(0)
    }
  }
  get visible(){return !this.reset && this.bl && this.awake && this.on && this.rgb && this.landscape}
  transfer(dc,b,keep){
    if(this.reset)return
    if(!dc){
      if(this.held)throw Error('truncated data')
      if([0x2a,0x2b,0x2c,0x36,0x3a,0xb0].includes(b[0])&&!keep)throw Error('split CS')
      if(b[0]===0x2c&&(!this.col||!this.row||!this.landscape))throw Error('invalid RAMWR')
    }else if(!this.held)throw Error('orphan data')
    this.spi(dc,b)
    this.held=keep
    if(dc&&!keep){
      if(this.op===0x2a)this.col=true
      if(this.op===0x2b)this.row=true
      if(this.op===0x2c){
        if(this.y!==this.y1+1||this.x!==this.x0)throw Error('short window')
        this.col=this.row=false
        this.windows=(this.windows||0)+1
      }
    }
  }
  spi(dc,b) {
    if(this.reset) return

    if(!dc) {
      if(b.length!==1){this.errors++;this.op=-1;return}
      this.op=b[0]
      if(this.commands.length<64)this.commands.push(this.op)
      if(this.op===0x11) this.awake=true
      if(this.op===0x29) this.on=true
      if(this.op===0x2c) {this.x=this.x0; this.y=this.y0}
      return
    }
    switch(this.op) {
      case 0xb0: if(b.length!==2||b[1]!==240)this.errors++;break;
      case 0x3a: this.rgb=b.length===1 && b[0]===0x55; break
      case 0x36: this.landscape=b.length===1 && b[0]===(this.spec.madctl??0x60); break
      case 0x2a: case 0x2b: {
        if(b.length!==4){this.errors++;return}
        const gap=this.op===0x2b?this.spec.gap:0,lo=b[0]*256+b[1]-gap, hi=b[2]*256+b[3]-gap
        if(lo<0 || hi<lo || hi>=(this.op===0x2a?this.spec.width:this.spec.height)) throw Error('window bounds')
        if(this.op===0x2a) {this.x0=lo;this.x1=hi}
        else {this.y0=lo;this.y1=hi}
        break
      }
      case 0x2c:
        if(b.length%2 || !this.rgb || this.x1===undefined || this.y1===undefined) {this.errors++;return}
        for(let i=0;i<b.length;) {
          if(this.y>this.y1) throw Error('window overrun')
          const j=2*(this.y*this.spec.width+this.x)
          const n=Math.min(b.length-i,2*(this.x1-this.x+1))
          if(!(n>0))throw Error('invalid window cursor')
          if(n>=32&&b instanceof Uint8Array)this.frame.set(b.subarray(i,i+n),j)
          else for(let k=0;k<n;k++)this.frame[j+k]=b[i+k]
          i+=n
          this.pixels+=n/2
          this.x+=n/2
          if(this.x>this.x1){this.x=this.x0;this.y++}
        }
        break
      default: this.errors++
    }
  }
}
