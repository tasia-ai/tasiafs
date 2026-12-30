// TFM5: lossless sample permutation for classic interleaved MP4.
// Every byte survives, including nonstandard boxes and encoder padding.
function mpLayout(meta,start,mediaLength,reading){
 const v=new DataView(meta.buffer,meta.byteOffset,meta.length)
 const u=i=>v.getUint32(i),put=(i,n)=>v.setUint32(i,n)
 function boxes(begin,end){
  const list=[]
  while(begin<end){
   const n=u(begin),type=String.fromCharCode(...meta.subarray(begin+4,begin+8))
   requireValid(n>=8&&begin+n<=end&&list.length<4096)
   list.push({type,i:begin,end:begin+n})
   begin+=n
  }
  return list
 }
 const root=boxes(0,meta.length)
 const one=(list,type)=>{
  const found=list.filter(x=>x.type===type)
  requireValid(found.length===1)
  return found[0]
 }
 const children=box=>boxes(box.i+8,box.end)
 const movie=one(root,'moov')
 requireValid(root[0].type==='ftyp'&&!root.some(x=>['mdat','moof'].includes(x.type)))
 const tracks=children(movie).filter(x=>x.type==='trak')
 requireValid(tracks.length>0&&tracks.length<=8)
 const chunks=[],lanes=[]
 let total=0
 for(const track of tracks){
  let box=track
  for(const name of ['mdia','minf','stbl'])box=one(children(box),name)
  const list=children(box),sz=one(list,'stsz'),co=one(list,'stco'),sc=one(list,'stsc')
  const count=u(sz.i+16),nc=u(co.i+12),nr=u(sc.i+12)
  requireValid(count>0&&(total+=count)<=200000&&nc>0&&nc<=count&&nr>0&&nr<=nc)
  requireValid(u(sz.i+12)===0&&sz.end===sz.i+20+count*4&&co.end===co.i+16+nc*4&&sc.end===sc.i+16+nr*12)
  const sizes=sz.i+20, samples=[]
  samples.avc=['avc1','avc3'].includes(String.fromCharCode(...meta.subarray(one(list,'stsd').i+20,one(list,'stsd').i+24)))
  lanes.push(samples)
  function transpose(inverse){
   const temp=meta.slice(sizes,sizes+4*count)
   for(let j=0;j<count;j++)for(let k=0;k<4;k++){
    const a=4*j+k,b=k*count+j
    meta[sizes+(inverse?a:b)]=temp[inverse?b:a]
   }
  }
  if(reading)transpose(true)
  let row=0,rank=0
  requireValid(u(sc.i+16)===1)
  for(let j=0;j<nc;j++){
   if(row+1<nr&&u(sc.i+28+row*12)===j+1)row++
   const n=u(sc.i+20+row*12),field=co.i+16+j*4
   requireValid(n>0&&n<=count-samples.length)
   const chunk={field,order:reading?(rank+=u(field)):u(field),samples:[],lane:lanes.length-1}
   for(let k=0;k<n;k++){
    const length=u(sizes+4*samples.length)
    requireValid(length>0)
    const s={length}
    chunk.samples.push(s);samples.push(s)
   }
   chunks.push(chunk)
  }
  if(!reading)transpose(false)
  requireValid(samples.length===count&&row===nr-1)
 }
 chunks.sort((a,b)=>a.order-b.order)
 let pos=start+8
 const ranks=tracks.map(()=>0)
 for(let i=0;i<chunks.length;i++){
  const c=chunks[i]
  requireValid(c.order===(reading?i+1:pos))
  if(reading)put(c.field,pos)
  else{
   requireValid(i+1>ranks[c.lane])
   put(c.field,i+1-ranks[c.lane])
   ranks[c.lane]=i+1
  }
  for(const s of c.samples){s.offset=pos-start-8;pos+=s.length}
 }
 requireValid(pos===start+8+mediaLength)
 return lanes
}
function mpSplit(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 let at=-1,len=0
 for(let i=0;i<bytes.length;){
  const n=v.getUint32(i)
  requireValid(n>=8&&i+n<=bytes.length)
  if(v.getUint32(i+4)===0x6d646174){requireValid(at<0);at=i;len=n-8}
  i+=n
 }
 requireValid(at>=8&&len>0&&bytes.length-len-8<=BLOCK)
 const meta=new Uint8Array(bytes.length-len-8)
 meta.set(bytes.subarray(0,at));meta.set(bytes.subarray(at+8+len),at)
 const lanes=mpLayout(meta,at,len,false)
 return {at,meta,lanes,media:bytes.subarray(at+8,at+8+len)}
}
// Group packet heads and tails by column, then copy residuals in sample order.
function permute(media,lanes,width,reading,planes){
 const out=reading?new Uint8Array(media.length):null
 let idx=0
 for(const samples of lanes){
  let headSize=0,bodySize=0
  for(const s of samples){
   s.h=Math.min(width,s.length)
   s.t=Math.min(12,s.length-s.h)
   headSize+=s.h+s.t;bodySize+=s.length-s.h-s.t
  }
  const head=reading?planes[idx++]:new Uint8Array(headSize)
  const body=reading?planes[idx++]:new Uint8Array(bodySize)
  requireValid(head.length===headSize&&body.length===bodySize)
  let j=0,k=0
  for(let col=0;col<width+12;col++)for(const s of samples){
   if(col<width?col>=s.h:col-width>=s.t)continue
   const offset=s.offset+(col<width?col:s.length-1-(col-width))
   const mask=samples.avc&&col<4&&s.length>=4?((s.length-4)>>>((3-col)*8))&255:0
   if(reading)out[offset]=head[j++]^mask
   else head[j++]=media[offset]^mask
  }
  for(const s of samples){
   const a=s.offset+s.h,n=s.length-s.h-s.t
   if(reading)out.set(body.subarray(k,k+n),a)
   else body.set(media.subarray(a,a+n),k)
   k+=n
  }
  if(!reading)planes.push(head,body)
 }
 return out
}
async function mpEncode(file,z,deep,models=[]){
 if(file.size>FRAME_LIMIT||file.size<64)return null
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(new DataView(bytes.buffer).getUint32(4)!==0x66747970)return null
 let parsed
 try{parsed=mpSplit(bytes)}catch{return null}
 const {at,meta,lanes,media}=parsed
 ui('result').textContent='Testing MP4 sample layouts…'
 const score=async(data,allowMix)=>{
  let payload=data,mode=0
  if(data.length){
   const compressed=z(data)
   if(compressed.length<payload.length){payload=compressed;mode=1}
   if(allowMix){
    await new Promise(resolve=>setTimeout(resolve,0));checkpoint()
    const mixed=mixBits(data)
    if(mixed.length<payload.length){payload=mixed;mode=2}
   }
  }
  return {payload,mode,n:data.length}
 }
 const first=await score(meta,true)
 let best
 for(const width of (deep?[12,16,24,36,48,64]:[16,36])){
  const planes=[]
  permute(media,lanes,width,false,planes)
  if(planes.some((d,i)=>i%2===0&&d.length>BLOCK))continue
  const heads=[]
  let cost=0
  for(let i=0;i<planes.length;i+=2){
   const head=await score(planes[i],true)
   cost+=head.payload.length+planes[i+1].length
   heads.push(head)
  }
  if(!best||cost<best.cost)best={cost,width,planes,heads}
 }
 if(!best)return null
 // TFM9 learns on metadata and sample boundaries. Retain the coded media bodies.
 async function improve(record,data){
  if(data.length<64||data.length>BLOCK)return
  for(const mib of models){
   const trial=await neural(data,mib)
   if(trial.length<record.payload.length){
    record.payload=trial
    record.mode=mib===2?3:4
   }
  }
 }
 await improve(first,meta)
 const records=[first]
 for(let j=0;j<lanes.length;j++){
  await improve(best.heads[j],best.planes[2*j])
  records.push(best.heads[j])
  const data=best.planes[2*j+1]
  for(let i=0;i<data.length;i+=BLOCK){
   checkpoint()
   const chunk=data.subarray(i,i+BLOCK)
   records.push(await score(chunk,deep&&!lanes[j].avc))
  }
 }
 const name=new TextEncoder().encode(file.name)
 if(name.length>2048||file.name.length>512)return null
 const header=new Uint8Array(17+name.length+9*records.length)
 const v=new DataView(header.buffer)
 header.set([84,70,77,records.some(r=>r.mode>2)?57:53,best.width])
 v.setUint32(5,at);v.setUint32(9,file.size)
 v.setUint16(13,name.length);v.setUint16(15,records.length)
 header.set(name,17)
 let pos=17+name.length
 for(const {payload,mode,n} of records){
  header[pos]=mode;v.setUint32(pos+1,n);v.setUint32(pos+5,payload.length)
  pos+=9
 }
 const body=new Blob([header,...records.map(r=>r.payload)])
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function mpDecode(blob,core,z){
 requireValid(blob.size<=FRAME_LIMIT+8192&&blob.size>=49)
 const bytes=new Uint8Array(await blob.arrayBuffer()),body=bytes.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),bytes.subarray(-32)))
 const v=new DataView(bytes.buffer)
 const width=bytes[4],at=v.getUint32(5),size=v.getUint32(9),len=v.getUint16(13),nr=v.getUint16(15)
 requireValid(width>0&&width<=64&&size<=FRAME_LIMIT&&len>0&&len<=2048&&nr>=2&&nr<=160)
 const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body.subarray(17,17+len))
 let pos=17+len,offset=pos+nr*9,total=8
 const codecs=[],parts=[]
 for(let i=0;i<nr;i++){
  checkpoint()
  const mode=bytes[pos],n=v.getUint32(pos+1),m=v.getUint32(pos+5)
  requireValid(n<=BLOCK&&(total+=n)<=size&&mode<=(bytes[3]===57?4:2)&&(mode===0?m===n:m>0&&m<n)&&offset+m<=body.length)
  const data=body.subarray(offset,offset+m)
  if(mode===2)await new Promise(resolve=>setTimeout(resolve,0))
  parts.push(mode===0?data.slice():mode===1?z(data,n):mode===2?mixBits(data,n):await neural(data,mode===3?2:32,n))
  codecs.push([0,2,4,12,13][mode])
  pos+=9;offset+=m
 }
 requireValid(total===size&&offset===body.length)
 const meta=parts.shift(),mediaLength=size-meta.length-8
 requireValid(at<=meta.length&&mediaLength>0)
 const lanes=mpLayout(meta,at,mediaLength,true),planes=[]
 for(const samples of lanes){
  const n=samples.reduce((sum,s)=>sum+Math.max(0,s.length-width-12),0)
  const head=parts.shift(),data=new Uint8Array(n)
  requireValid(head!==undefined)
  for(let i=0;i<n;i+=BLOCK){
   const piece=parts.shift()
   requireValid(piece&&piece.length===Math.min(n-i,BLOCK))
   data.set(piece,i)
  }
  planes.push(head,data)
 }
 requireValid(!parts.length)
 const media=permute({length:mediaLength},lanes,width,true,planes)
 const box=new Uint8Array([0,0,0,0,109,100,97,116])
 new DataView(box.buffer).setUint32(0,mediaLength+8)
 const file=new File([meta.subarray(0,at),box,media,meta.subarray(at)],name,{type:'video/mp4'})
 return {files:[file],logical:size,count:nr,unique:nr,codecs,mp4:lanes.map(l=>l.length).join(' + ')}
}
