// TFA9 online logistic context predictor, 2 or 32 MiB of learned weights.
async function neural(input,mib,length=0){
 const read=length>0,n=length||input.length
 const out=new Uint8Array(read?n:n*2+32),counts=new Uint8Array(1<<24)
 const indices=new Int32Array(20),features=new Int32Array(20),hashes=new Uint32Array(20)
 const weights=new Int32Array(20*8*12).fill(16)
 const local=new Int32Array(20*512).fill(8)
 const logs=Int32Array.from({length:256},(_,i)=>Math.round(32*Math.log2(i+.06)))
 const sigmoid=Int32Array.from({length:1025},(_,i)=>Math.max(1,Math.min(65535,Math.round(65536/(1+2**((512-i)/32))))))
 let low=0,high=0xffffffff,code=0,pos=0
 if(read){
  requireValid(input.length>=4)
  code=new DataView(input.buffer,input.byteOffset).getUint32(0);pos=4
 }
 // Sparse online logistic layer. Separate from the base mixer's gradient.
 const theta=new Float32Array(mib*262144),keys=new Uint32Array(32),sign=new Int8Array(32)
 const buckets=Uint8Array.from({length:256},(_,i)=>i<8?i:Math.min(15,5+Math.floor(Math.log2(i))))
 const slots=theta.length-8192
 const buffer=read?out:input,positions=new Int32Array(1<<19)
 let match=-1,run=0,word=0,previous=0,classes=0,wordLength=0,column=0
 for(let i=0;i<n;i++){
  if(i && !(i%32768) && typeof window!=='undefined'){
   checkpoint()
   ui('result').textContent='Learning · '+mib+' MiB · '+Math.floor(100*i/n)+'%'
   await new Promise(resolve=>setTimeout(resolve,0))
  }
  const hash=(Math.imul(hashes[4],0x9e3779b1)>>>13)
  if(match<0&&positions[hash])match=positions[hash]-1
  positions[hash]=i+1
  const prediction=match<0?-1:buffer[match]
  let matching=match>=0
  let prefix=1
  for(let bit=7;bit>=0;bit--){
   let confidence=0
   for(let j=0;j<19;j++){
    const slot=j===0?prefix:j===1?256+(hashes[1]&255)*256+prefix:
     66048+((Math.imul((hashes[j]^(hashes[j]>>>16))+prefix*16777619+j*127,0x9e3779b1)>>>0)%8322560)
    const k=indices[j]=slot*2
    const a=counts[k],b=counts[k+1]
    features[j]=logs[b]-logs[a]
    if(j<=7&&a+b>0)confidence=j
   }
   features[19]=matching?((prediction>>bit)&1?1:-1)*Math.min(384,96+run*6):0
   const w=(bit*12+(matching?run>=12?11:run>=3?10:9:Math.min(8,confidence)))*20
   const base=20*(prefix+(matching?256:0))
   let sum=0
   for(let j=0;j<20;j++)sum+=(weights[w+j]+local[base+j])*features[j]
   const original=sigmoid[Math.max(0,Math.min(1024,512+Math.round(sum/256)))]
   let adjust=0
   for(let j=0;j<19;j++){
    const a=counts[indices[j]],b=counts[indices[j]+1]
    keys[j]=256*j+buckets[Math.max(a,b)]*16+buckets[Math.min(a,b)]
    sign[j]=Math.sign(b-a)
    adjust+=sign[j]*theta[keys[j]]
   }
   for(let j=0;j<9;j++){
    const h=(j===8?classes:hashes[j])+prefix*16777619+j*127
    const key=keys[19+j]=8192+((Math.imul(h^(h>>>16),0x9e3779b1)>>>0)%slots)
    adjust+=theta[key]
   }
   sum+=adjust*8192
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
     if(pos+4>out.length)throw Error("Predictor overflow")
     out[pos++]=low>>>24
    }
    low=(low<<8)>>>0;high=((high<<8)|255)>>>0
   }
   const error=one*65536-original
   const grad=one-p/65536
   for(let j=0;j<19;j++)theta[keys[j]]+=.004*sign[j]*grad
   for(let j=19;j<28;j++)theta[keys[j]]+=.018*grad
   for(let j=0;j<20;j++){
    weights[w+j]=Math.min(768,Math.max(-512,weights[w+j]+Math.round(error*features[j]/1310720)))
    local[base+j]=Math.min(512,Math.max(-512,local[base+j]+Math.round(error*features[j]/1572864)))
    if(j===19)continue
    const k=indices[j]+one
    if(counts[k]<255)counts[k]++
    if(counts[k^1]>5)counts[k^1]=3+(counts[k^1]>>1)
   }
   if(matching&&one!==((prediction>>bit)&1))matching=false
   prefix=prefix*2+one
  }
  const value=prefix&255
  if(read)out[i]=value
  if(matching){match++;run++}else{match=-1;run=0}
  const x=i>0?buffer[i-1]:0,y=i>=2?buffer[i-2]:0,z=i>=3?buffer[i-3]:0
  if((value>=65&&value<=90)||(value>=97&&value<=122)||value===95){
   word=Math.imul(word,31)+(value|32);wordLength++
  }else if(wordLength){previous=word;wordLength=0;word=0}
  column=value===10?0:column+1
  const cls=value>127?8+(value>>>5):value===32?1:value===10?2:value<32?3:value>=48&&value<=57?4:value>=65&&value<=90?5:value>=97&&value<=122?6:7
  classes=(classes<<4)|cls
  hashes[8]=word
  hashes[9]=x
  hashes[10]=z
  hashes[11]=(z<<8)|value
  hashes[12]=(y<<8)|value
  hashes[13]=Math.imul(previous,71)+word
  hashes[14]=classes&0xfffff
  hashes[15]=(classes<<8)|value
  hashes[16]=((i&7)<<8)|value
  hashes[17]=(wordLength<<8)|value
  hashes[18]=(value<<8)|(i>=7?buffer[i-7]:0)
  for(let j=7;j>=2;j--)hashes[j]=Math.imul(hashes[j-1]+1,1000003)+value
  hashes[1]=value
 }
 if(read){requireValid(pos===input.length&&code===low);return out}
 if(pos+4>out.length)throw Error("Predictor overflow")
 new DataView(out.buffer).setUint32(pos,low)
 return out.slice(0,pos+4)
}

const AI_LIMIT=32*1024*1024
async function aiPack(files,mib){
 requireValid([2,32].includes(mib)&&files.length>0&&files.length<=128)
 const items=[]
 for(const file of files){
  const name=new TextEncoder().encode(file.name)
  requireValid(name.length>0&&name.length<=2048)
  const data=new Uint8Array(await file.arrayBuffer())
  items.push({name,data,id:items.length,signature:files.length>1?fingerprint(data):null})
 }
 let plain=serializeGroup(items)
 requireValid(plain.length<=AI_LIMIT+524288)
 if(files.length>1&&plain.length<=SOLID_LIMIT+524288){
  const z=await zstd(SOLID_LIMIT+524288,19),alt=serializeGroup(similarOrder(items))
  if(z(alt).length<z(plain).length)plain=alt
 }
 const h=Uint8Array.of(84,70,65,57,mib,0,0,0,0)
 new DataView(h.buffer).setUint32(5,plain.length,true)
 const body=new Blob([h,await neural(plain,mib)])
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function aiRestore(blob,core){
 requireValid(blob.size>=45&&blob.size<=2*(AI_LIMIT+524288)+73)
 const raw=new Uint8Array(await blob.arrayBuffer()),body=raw.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),raw.subarray(-32)))
 const n=new DataView(raw.buffer).getUint32(5,true),mib=body[4]
 requireValid([2,32].includes(mib)&&n>0&&n<=AI_LIMIT+524288)
 const bytes=await neural(body.subarray(9),mib,n)
 const count=bytes[0],items=[],files=[]
 requireValid(count>=1&&count<=128)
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
 requireValid(pos+logical===bytes.length&&logical<=AI_LIMIT)
 for(const {id,name,size} of items){
  requireValid(!files[id])
  files[id]=new File([bytes.subarray(pos,pos+size)],name)
  pos+=size
 }
 return {files,logical,solid:"AI "+mib+" MiB",count:1,unique:1,codecs:[]}
}
