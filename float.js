// Lossless 32-bit word stream. Operates on bit patterns including NaN payloads.
function floatStream(data,length=0){
 const read=length>0,n=length||data.length,words=new Uint32Array(n/4)
 const dst=new Uint8Array(read?n:n*2+32),view=new DataView(data.buffer,data.byteOffset,data.length)
 let lo=0,hi=0xffffffff,pos=0,code=0
 if(read){code=view.getUint32(pos);pos+=4}
 const counts=new Uint16Array(1<<18),strides=[1,4,8,16,32,64,128,256,512,1024,2048,4096]
 let stride=0
 for(let i=0;i<words.length;i++){
  if(i%128===0){
   let best=80;stride=0
   for(const k of strides)if(i>=128+k){
    let score=0
    for(let j=i-128;j<i;j++)if(Math.abs((words[j]-words[j-k])|0)<(1<<23))score++
    if(score>best){stride=k;best=score}
   }
  }
  let x=read?0:view.getUint32(i*4,true)
  if(stride){
   const d=(x-words[i-stride])|0
   x=(d<<1)^(d>>31)
  }else x=(x<<1)|(x>>>31)
  let prefix=1,v=0
  for(let bit=31;bit>=0;bit--){
   const index=(stride?131072:0)+prefix*2
   const learn=bit>=16
   const a=learn?counts[index]:0,b=learn?counts[index+1]:0
   const prior=bit>23?1:bit>20?4:64
   const p=Math.max(1,Math.min(65535,Math.round(65536*(b+prior)/(a+b+2*prior))))
   const mid=lo+Math.floor((hi-lo)*p/65536)
   const one=read?Number(code<=mid):(x>>>bit)&1
   if(one)hi=mid
   else lo=mid+1
   if(learn){
    if(a+b>=2048){counts[index]>>=1;counts[index+1]>>=1}
    counts[index+one]++
   }
   prefix=prefix*2+one
   v=(v<<1)|one
   while((lo>>>24)===(hi>>>24)){
    if(read){requireValid(pos<data.length);code=(code<<8|data[pos++])>>>0}
    else dst[pos++]=lo>>>24
    lo=lo<<8>>>0;hi=(hi<<8|255)>>>0
   }
  }
  words[i]=stride?words[i-stride]+((v>>>1)^-(v&1)):(v>>>1)|(v<<31)
 }
 if(read){
  requireValid(pos===data.length&&code===lo)
  const out=new DataView(dst.buffer)
  for(let i=0;i<words.length;i++)out.setUint32(i*4,words[i],true)
  return dst
 }
 requireValid(pos+4<=dst.length)
 new DataView(dst.buffer).setUint32(pos,lo)
 return dst.slice(0,pos+4)
}
// Look for one long, aligned, non-overlapping duplicate (e.g. tied weights).
function tiedRange(src){
 const table=new Int32Array(1<<18),v=new DataView(src.buffer,src.byteOffset,src.length)
 let from=0,to=0,length=0
 for(let i=0;i+32<=src.length;i+=32){
  const key=Math.imul(v.getUint32(i,true)^v.getUint32(i+16,true),0x9e3779b1)>>>14
  const p=table[key]-1
  table[key]=i+1
  if(p<0||i-p<=length)continue
  let n=0
  while(i+n<src.length&&p+n<i&&src[p+n]===src[i+n])n++
  n-=n%4
  if(n>length&&n>=256){from=p;to=i;length=n;i+=n-n%32-32}
 }
 return [from,to,length]
}
async function floatPack(file,mib){
 const src=new Uint8Array(await file.arrayBuffer()),name=new TextEncoder().encode(file.name)
 requireValid(src.length>=16388&&src.length<=AI_LIMIT&&src.length%4===0&&name.length>0&&name.length<=2048)
 const [from,to,len]=tiedRange(src)
 const input=new Uint8Array(src.length-len)
 input.set(src.subarray(0,to))
 input.set(src.subarray(to+len),to)
 const split=Math.min(16384,input.length)
 const front=await neural(input.subarray(0,split),mib)
 const rest=floatStream(input.subarray(split))
 const head=new Uint8Array(27),v=new DataView(head.buffer)
 head.set([84,70,71,57,mib])
 v.setUint16(5,name.length,true)
 ;[src.length,from,to,len,front.length].forEach((x,i)=>v.setUint32(7+i*4,x,true))
 const body=new Blob([head,name,front,rest])
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function floatRestore(blob,core){
 requireValid(blob.size>=68&&blob.size<=AI_LIMIT*2+4096)
 const raw=new Uint8Array(await blob.arrayBuffer()),body=raw.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),raw.subarray(-32)))
 const v=new DataView(raw.buffer),mib=body[4],nl=v.getUint16(5,true)
 const [size,from,to,len,fl]=[0,1,2,3,4].map(i=>v.getUint32(7+i*4,true))
 requireValid([2,32].includes(mib)&&size>=16388&&size<=AI_LIMIT&&!(size%4||len%4)&&from+len<=to&&to+len<=size&&nl>0&&nl<=2048&&fl>=4&&27+nl+fl+4<=body.length)
 const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body.subarray(27,27+nl))
 const split=Math.min(16384,size-len),start=27+nl,plain=new Uint8Array(size)
 plain.set(await neural(body.subarray(start,start+fl),mib,split))
 if(size-len>split)plain.set(floatStream(body.subarray(start+fl),size-len-split),split)
 else requireValid(start+fl+4===body.length&&v.getUint32(start+fl)===0)
 plain.copyWithin(to+len,to,size-len)
 plain.copyWithin(to,from,from+len)
 return {files:[new File([plain],name)],logical:size,count:1,unique:1,solid:'GGUF · '+mib+' MiB',codecs:[]}
}
