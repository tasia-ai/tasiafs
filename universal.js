// TFP6. Fixed-point logistic mixing of bit counts from nested byte histories.
// Tables round log2 counts and sigmoid probabilities to exact integers.
function contextCodec(input,length=0){
 const read=length>0,n=length||input.length
 const out=new Uint8Array(n),counts=new Uint8Array(1<<23)
 const indices=new Int32Array(7),features=new Int32Array(7),hashes=new Uint32Array(7)
 const weights=new Int32Array(7*8*4).fill(40)
 const logs=Int32Array.from({length:256},(_,i)=>Math.round(32*Math.log2(i+.15)))
 const sigmoid=Int32Array.from({length:1025},(_,i)=>Math.max(1,Math.min(65535,Math.round(65536/(1+2**((512-i)/32))))))
 let low=0,high=0xffffffff,code=0,pos=0
 if(read){
  requireValid(input.length>=4)
  code=new DataView(input.buffer,input.byteOffset).getUint32(0);pos=4
 }
 for(let i=0;i<n;i++){
  let prefix=1
  for(let bit=7;bit>=0;bit--){
   let confidence=0
   for(let j=0;j<7;j++){
    const slot=j===0?prefix:j===1?256+(hashes[1]&255)*256+prefix:
     66048+((Math.imul(hashes[j]^prefix,0x9e3779b1)>>>0)%4128256)
    const k=indices[j]=slot*2
    const a=counts[k],b=counts[k+1]
    features[j]=logs[b]-logs[a]
    if(a+b>0)confidence=j
   }
   const w=(bit*4+(confidence>=5?3:confidence>=3?2:confidence>=1?1:0))*7
   let sum=0
   for(let j=0;j<7;j++)sum+=weights[w+j]*features[j]
   const p=sigmoid[Math.max(0,Math.min(1024,512+Math.round(sum/256)))]
   const cut=low+Math.floor((high-low)*p/65536)
   const one=read?Number(code<=cut):(input[i]>>bit)&1
   if(one)high=cut
   else low=cut+1
   while((low>>>24)===(high>>>24)){
    if(read){
     requireValid(pos<input.length)
     code=((code<<8)|input[pos++])>>>0
    }else{
     if(pos+4>=n)return input
     out[pos++]=low>>>24
    }
    low=(low<<8)>>>0;high=((high<<8)|255)>>>0
   }
   const error=one*65536-p
   for(let j=0;j<7;j++){
    weights[w+j]=Math.min(768,Math.max(-512,weights[w+j]+Math.round(error*features[j]/2097152)))
    const k=indices[j]+one
    if(counts[k]<255)counts[k]++
    if(counts[k^1]>5)counts[k^1]=3+(counts[k^1]>>1)
   }
   prefix=prefix*2+one
  }
  const value=prefix&255
  if(read)out[i]=value
  for(let j=6;j>=2;j--)hashes[j]=Math.imul(hashes[j-1]+1,257)+value
  hashes[1]=value
 }
 if(read){requireValid(pos===input.length&&code===low);return out}
 if(pos+4>=n)return input
 new DataView(out.buffer).setUint32(pos,low)
 return out.slice(0,pos+4)
}

// Cyclic Burrows-Wheeler transform and move-to-front ranks.
function bwt(src){
 const n=src.length,order=new Uint32Array(n),tmp=new Uint32Array(n)
 let rank=Uint32Array.from(src),next=new Uint32Array(n)
 const count=new Uint32Array(Math.max(256,n))
 for(const x of src)count[x]++
 for(let i=1;i<256;i++)count[i]+=count[i-1]
 for(let i=0;i<n;i++)order[--count[src[i]]]=i
 for(let h=1;h<n;h*=2){
  count.fill(0)
  for(let i=0;i<n;i++){
   const k=tmp[i]=(order[i]+n-h)%n
   count[rank[k]]++
  }
  for(let i=1;i<count.length;i++)count[i]+=count[i-1]
  for(let i=n-1;i>=0;i--)order[--count[rank[tmp[i]]]]=tmp[i]
  let r=0
  next[order[0]]=0
  for(let i=1;i<n;i++){
   const a=order[i-1],b=order[i]
   if(rank[a]!==rank[b]||rank[(a+h)%n]!==rank[(b+h)%n])r++
   next[b]=r
  }
  ;[rank,next]=[next,rank]
  if(r===n-1)break
 }
 const list=Uint8Array.from({length:256},(_,i)=>i),out=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const value=src[(order[i]+n-1)%n],index=list.indexOf(value)
  out[i]=index
  list.copyWithin(1,0,index);list[0]=value
 }
 return {out,row:order.indexOf(0)}
}
function unbwt(src,row){
 const n=src.length,links=new Uint32Array(n),count=new Uint32Array(256)
 requireValid(row<n)
 const list=Uint8Array.from({length:256},(_,i)=>i),out=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const index=src[i],v=list[index]
  list.copyWithin(1,0,index);list[0]=v
  src[i]=v;links[i]=count[v]++
 }
 let sum=0
 for(let i=0;i<256;i++){const f=count[i];count[i]=sum;sum+=f}
 for(let i=n-1;i>=0;i--){
  out[i]=src[row];row=links[row]+count[out[i]]
 }
 return out
}
function widths(data){
 const n=Math.min(4096,data.length)
 const scores=[]
 for(let step=1;step<=Math.min(256,n>>2);step++){
  let score=0
  const bins=new Uint16Array(256)
  for(let i=step;i<n;i++)score+=bins[(data[i]-data[i-step])&255]++
  scores.push([score/(n-step)**2,step])
 }
 return scores.sort((a,b)=>b[0]-a[0]).slice(0,4)
}
function decorate(bytes,id){
 const result=new Uint8Array(bytes.length+4)
 new DataView(result.buffer).setUint32(0,id)
 result.set(bytes,4)
 return result
}
function universal(data,core,z,current,maximum){
 if(data.length<16||current<8)return null
 const scores=widths(data)
 let best=null
 function trial(payload,id,codec){
  if(payload.length+4<current){
   best={payload:decorate(payload,id),codec}
   current=best.payload.length
  }
 }
 if(scores[0][0]>.005){
  for(const [,step] of scores){
   let d=data
   for(let pass=0;pass<2;pass++){
    d=core('stride',d,step)
    trial(z(d),step+pass*256,6)
   }
  }
 }
 const digits=decimalRuns(data)
 if(digits){
  const packed=z(digits)
  if(packed.length<current){best={payload:packed,codec:10};current=packed.length}
 }
 if(maximum&&current>64){
  const packed=contextCodec(data)
  if(packed.length<current){best={payload:packed,codec:7};current=packed.length}
  if(current>data.length*.08){
   const {out,row}=bwt(data)
   trial(z(out),row,8)
   trial(contextCodec(out),row,9)
  }
 }
 return best
}
function decodeUniversal(c,data,n,core,z){
 if(c===10)return decimalRuns(z(data,n),true)
 if(c===7)return contextCodec(data,n)
 requireValid(data.length>4)
 const id=new DataView(data.buffer,data.byteOffset).getUint32(0)
 let d=c===9?contextCodec(data.subarray(4),n):z(data.subarray(4),n)
 if(c===6){
  requireValid(id>=1&&id<=512)
  const step=(id-1)%256+1
  if(id>256)d=core('integrate',d,step)
  return core('integrate',d,step)
 }
 return unbwt(d,id)
}

// Preserve digit runs in place. Model each column by its previous value
// and decimal width. Modulo arithmetic retains every leading zero.
function decimalRuns(src,inverse=false){
 const out=src.slice(),last=new Uint32Array(256)
 let field=0,used=0
 for(let i=0;i<src.length;){
  if(src[i]===10)field=0
  if(src[i]<48||src[i]>57){i++;continue}
  let j=i
  while(j<src.length&&src[j]>=48&&src[j]<=57)j++
  const column=field++&255
  if(j-i<=9){
   let value=0,scale=1
   for(let p=i;p<j;p++){value=value*10+src[p]-48;scale*=10}
   let next=(scale+value+(inverse?1:-1)*(last[column]%scale))%scale
   last[column]=inverse?next:value
   for(let p=j-1;p>=i;p--){out[p]=48+next%10;next=Math.floor(next/10)}
   used+=j-i
  }
  i=j
 }
 return used*8>=src.length||inverse?out:null
}
