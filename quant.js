// GF9 pair trial. GGUF v3 little endian. Unrecognized layouts fall back.
function quantPair(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 let p=4
 const u=()=>{p+=4;return v.getUint32(p-4,true)}
 const wide=()=>{const x=u();if(u())throw Error('Large GGUF');return x}
 const skip=()=>{const n=wide();p+=n;if(p>bytes.length)throw Error('Length')}
 const widths=[1,1,2,2,4,4,4,1,0,0,8,8,8]
 function value(t,n=1){
  if(widths[t])p+=n*widths[t]
  else if(t===8&&n<=1000000){for(let i=0;i<n;i++)skip()}
  else throw Error('Metadata')
 }
 try{
  if(u()!==3)return
  const count=wide(),fields=wide()
  if(count>65536||fields>65536)return
  for(let i=0;i<fields;i++){
   skip()
   const t=u()
   if(t===9)value(u(),wide())
   else value(t)
  }
  const q4=new Map(),q8=new Map()
  for(let i=0;i<count;i++){
   skip()
   const d=u()
   if(d<1||d>4)return
   const shape=Array.from({length:d},wide)
   const t=u(),offset=wide(),blocks=shape.reduce((a,b)=>a*b,1)/32
   if(Number.isInteger(blocks)&&blocks>=256&&blocks<=bytes.length/52&&(t===2||t===8)){
    const map=t===2?q4:q8,key=shape.join(',')
    if(!map.has(key))map.set(key,{offset,blocks,width:shape[0]})
   }
  }
  const base=Math.ceil(p/32)*32
  let best
  for(const [key,a] of q4){
   const b=q8.get(key)
   if(!b)continue
   const x=base+a.offset,y=base+b.offset,n=a.blocks
   if(x+18*n>y||y+34*n>bytes.length||best&&n<=best.n)continue
   best={x,y,n,width:a.width}
  }
  return best
 }catch{return}
}
// Estimate Q4_0 scale from Q8_0 and the sign of the largest coefficient.
// Signed differences are stored modulo 65536, preserving even unusual FP16 encodings.
function scalePrediction(raw,b){
 const bits=raw[b]|(raw[b+1]<<8),e=bits>>>10
 if(e<1||e>26)return 0
 let m=(1024+(bits&1023))*127,exp=e+4
 if(m<131072){m*=2;exp--}
 let sign=0
 for(let j=2;j<34;j++){
  const v=raw[b+j]
  if(v===127||v===129){sign=v===127?32768:0;break}
 }
 return sign+exp*1024+Math.round(m/128)-1024
}
function quantTransform(src,x,y,n,restore,scale=true){
 const dst=src.slice()
 for(let i=0;i<n;i++){
  const a=x+18*i,b=y+34*i
  for(let k=0;k<2;k++){
   if(restore){
    dst[a+k]=src[x+n*k+i]
    dst[b+k]=src[y+n*k+i]
   }else{
    dst[x+n*k+i]=src[a+k]
    dst[y+n*k+i]=src[b+k]
   }
  }
  for(let j=0;j<32;j++){
   if(restore)dst[b+2+j]=src[y+2*n+32*i+j]
   else dst[y+2*n+32*i+j]=src[b+2+j]
  }
  const raw=restore?dst:src
  if(scale){
   const pred=scalePrediction(raw,b)
   if(restore){
    const val=(dst[a]|(dst[a+1]<<8))+pred
    dst[a]=val;dst[a+1]=val>>>8
   }else{
    const val=(src[a]|(src[a+1]<<8))-pred
    dst[x+i]=val;dst[x+n+i]=val>>>8
   }
  }
  const sign=(raw[a+1]&128)?-1:1
  for(let j=0;j<16;j++){
   const k=x+2*n+16*i+j
   const q=restore?src[k]:src[a+2+j]
   let packed=0
   for(let h=0;h<2;h++){
    const s=raw[b+2+j+h*16]<<24>>24
    const pred=Math.max(0,Math.min(15,8+Math.round(sign*s*8/127)))
    packed|=(((q>>>(h*4))+(restore?pred:-pred))&15)<<(h*4)
   }
   if(restore)dst[a+2+j]=packed
   else dst[k]=packed
  }
 }
 return dst
}
// Learn a byte template from the final 128 rows, which are kept verbatim.
// Only use it when the sampled rows have strong recurring columns.
function quantLayout(data,y,n,width,restore){
 const begin=y+2*n,end=y+34*n
 if(width){
  const boundary=end-width*128,template=new Uint8Array(width)
  const hist=new Uint16Array(256)
  let hits=0
  for(let j=0;j<width;j++){
   hist.fill(0)
   let best=0
   for(let p=boundary+j;p<end;p+=width){
    const value=data[p]
    if(++hist[value]>best){best=hist[value];template[j]=value}
   }
   hits+=best
  }
  if(!restore&&hits<width*32)width=0
  if(width)for(let i=begin;i<boundary;i+=width){
   for(let j=0;j<width;j++)data[i+j]+=restore?template[j]:-template[j]
  }
 }
 const count=Math.floor((data.length-end)/18)
 const tail=data.slice(end)
 for(let j=0;j<count;j++){
  for(let k=0;k<18;k++){
   const ix=k<2?k*count+j:2*count+16*j+k-2
   if(restore)data[end+18*j+k]=tail[ix]
   else data[end+ix]=tail[18*j+k]
  }
 }
 return width
}
async function quantPack(file,mib){
 const bytes=new Uint8Array(await file.arrayBuffer()),pair=quantPair(bytes)
 if(!pair)return
 const {x,y,n}=pair,trans=quantTransform(bytes,x,y,n,false)
 const width=quantLayout(trans,y,n,pair.width>0&&pair.width<=4096&&32*n%pair.width===0&&32*n>=256*pair.width?pair.width:0,false)
 const name=new TextEncoder().encode(file.name)
 const h=new Uint8Array(29),v=new DataView(h.buffer)
 h.set([84,70,81,57,mib|192]);v.setUint16(5,name.length,true);v.setUint16(27,width,true)
 const split=Math.min(x,524288),front=await neural(trans.subarray(0,split),mib)
 ;[bytes.length,x,y,n,front.length].forEach((a,i)=>v.setUint32(7+4*i,a,true))
 const parts=[h,name,front],z=await zstd(1048576,17)
 for(let i=split;i<bytes.length;i+=1048576){
  const block=trans.subarray(i,i+1048576),packed=z(block)
  const data=packed.length<block.length?packed:block
  const len=new Uint8Array(4)
  new DataView(len.buffer).setUint32(0,data.length,true)
  parts.push(len,data)
 }
 const body=new Blob(parts)
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function quantRestore(blob,core){
 requireValid(blob.size>=68&&blob.size<=AI_LIMIT+1048576)
 const raw=new Uint8Array(await blob.arrayBuffer()),body=raw.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),raw.subarray(-32)))
 const v=new DataView(raw.buffer),mib=body[4]&63,nl=v.getUint16(5,true)
 const [size,x,y,n,fl]=[0,1,2,3,4].map(i=>v.getUint32(7+i*4,true))
 requireValid([2,32].includes(mib)&&size<=AI_LIMIT&&x>0&&n>=256&&x+18*n<=y&&y+34*n<=size&&nl>0&&nl<=2048&&fl>=4&&27+nl+fl<=body.length)
 const header=body[4]&64?29:27,width=header===29?v.getUint16(27,true):0
 requireValid(!width||(width<=4096&&32*n%width===0&&32*n>=width*256))
 const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body.subarray(header,header+nl))
 const split=Math.min(x,524288),trans=new Uint8Array(size),z=await zstd(1048576,17)
 let pos=header+nl
 trans.set(await neural(body.subarray(pos,pos+fl),mib,split))
 pos+=fl
 for(let i=split;i<size;i+=1048576){
  const len=v.getUint32(pos,true),target=Math.min(1048576,size-i)
  pos+=4
  requireValid(len>0&&len<=target&&pos+len<=body.length)
  const data=body.subarray(pos,pos+len)
  trans.set(len===target?data:z(data,target),i)
  pos+=len
 }
 requireValid(pos===body.length)
 if(header===29)quantLayout(trans,y,n,width,true)
 return {files:[new File([quantTransform(trans,x,y,n,true,!!(body[4]&128))],name)],logical:size,count:1,unique:1,solid:'GGUF Q4/Q8 · '+mib+' MiB',codecs:[]}
}
