// TFC7 solid collections. Header, names and data share a single coding history.
// The decoder never needs a separate training corpus or dictionary file.
const SOLID_LIMIT=8*1024*1024
function fingerprint(bytes){
 const set=new Set()
 let h=0
 for(let i=0;i<bytes.length;i++){
  h=((h<<8)|bytes[i])>>>0
  if(i>=3){
   const f=Math.imul(h^(h>>>16),0x9e3779b1)>>>0
   if((f&15)===0)set.add(f>>>16)
  }
 }
 return set
}
function similarOrder(items){
 const rest=items.slice().sort((a,b)=>a.data.length-b.data.length)
 const out=[]
 while(rest.length){
  let index=0,best=0
  if(out.length){
   const a=out[out.length-1].signature
   for(let j=0;j<rest.length;j++){
    const b=rest[j].signature
    let matches=0
    for(const k of (a.size<b.size?a:b))if((a.size<b.size?b:a).has(k))matches++
    const score=matches/(a.size+b.size-matches||1)
    if(score>best){best=score;index=j}
   }
  }
  out.push(rest.splice(index,1)[0])
 }
 return out
}
function serializeGroup(items){
 const index=[items.length]
 function write(n){
  while(n>=128){index.push(128|(n&127));n>>>=7}
  index.push(n)
 }
 for(const item of items){
  index.push(item.id);write(item.name.length);index.push(...item.name);write(item.data.length)
 }
 const bytes=new Uint8Array(index.length+items.reduce((s,x)=>s+x.data.length,0))
 bytes.set(index)
 let pos=index.length
 for(const x of items){bytes.set(x.data,pos);pos+=x.data.length}
 return bytes
}
async function solidPack(files,maximum){
 const items=[]
 for(const file of files){
  const name=new TextEncoder().encode(file.name)
  requireValid(name.length>0&&name.length<=2048)
  const data=new Uint8Array(await file.arrayBuffer())
  items.push({name,data,id:items.length,signature:fingerprint(data)})
 }
 const z=await zstd(SOLID_LIMIT+524288,maximum?19:12)
 const orders=[items,similarOrder(items)]
 let best=null,plain=null
 function consider(bytes,payload,mode){
  if(!best||payload.length<best.payload.length){plain=bytes;best={payload,mode}}
 }
 for(const order of orders){
  checkpoint()
  const bytes=serializeGroup(order)
  consider(bytes,z(bytes),0)
 }
 if(maximum&&plain.length<=524288){
  const input=plain
  for(const mode of [1,2,3,4]){
   ui('result').textContent='Learning shared contexts · '+mode+' / 4'
   await new Promise(resolve=>setTimeout(resolve,0));checkpoint()
   if(mode===1||mode===3||mode===4){
    const coded=mode===4?extended(input):mode===3?learned(input):contextCodec(input)
    if(coded.length<input.length)consider(input,coded,mode)
   }else{
    const {out,row}=bwt(input),coded=contextCodec(out)
    if(coded.length<out.length)consider(input,decorate(coded,row),2)
   }
  }
 }
 const prefix=new Uint8Array([84,70,67,best.mode===4?56:55,best.mode,0,0,0,0])
 new DataView(prefix.buffer).setUint32(5,plain.length,true)
 const body=new Blob([prefix,best.payload])
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function solidRestore(blob,core){
 requireValid(blob.size>=42&&blob.size<=SOLID_LIMIT+524288)
 const raw=new Uint8Array(await blob.arrayBuffer()),body=raw.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),raw.subarray(-32)))
 const n=new DataView(raw.buffer).getUint32(5,true),mode=body[4],coded=body.subarray(9)
 requireValid((body[3]===56?mode===4:mode<=3)&&n>0&&n<=(mode===0?SOLID_LIMIT+524288:524288))
 const z=await zstd(SOLID_LIMIT+524288)
 const bytes=mode===0?z(coded,n):mode===4?extended(coded,n):mode===3?learned(coded,n):mode===1?contextCodec(coded,n):decodeUniversal(9,coded,n,core,z)
 const count=bytes[0],items=[],files=[]
 requireValid(count>=2&&count<=128)
 let pos=1,logical=0
 function read(){
  let value=0
  for(let i=0;i<4;i++){
   requireValid(pos<bytes.length)
   const b=bytes[pos++]
   value+=(b&127)*2**(7*i)
   if(b<128)return value
  }
  requireValid(false)
 }
 for(let i=0;i<count;i++){
  const id=bytes[pos++],len=read()
  requireValid(id<count&&len>0&&len<=2048&&pos+len<=bytes.length)
  const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(pos,pos+len))
  pos+=len
  const size=read()
  logical+=size
  items.push({id,name,size})
 }
 requireValid(pos+logical===bytes.length&&logical<=SOLID_LIMIT)
 for(const {id,name,size} of items){
  requireValid(!files[id])
  files[id]=new File([bytes.subarray(pos,pos+size)],name)
  pos+=size
 }
 return {files,logical,solid:['Zstandard','Context','BWT + Context','Learned matches','Extended context'][mode],count:1,unique:1,codecs:[]}
}
