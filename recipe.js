// TFI1: bounded reconstruction programs. No code evaluation, external model or file references.
const recipeLimit=32*1024*1024
function recipeJoin(parts){
 const out=new Uint8Array(parts.reduce((n,x)=>n+x.length,0))
 let off=0
 for(const x of parts){out.set(x,off);off+=x.length}
 return out
}
function recipeInts(...values){
 const a=[]
 for(let n of values){
  requireValid(Number.isSafeInteger(n)&&n>=0&&n<=0x7fffffff)
  while(n>=128){a.push(128|(n&127));n>>>=7}
  a.push(n)
 }
 return Uint8Array.from(a)
}
function recipeFilter(src,op,k,reverse){
 if(!op)return src
 const dst=new Uint8Array(src.length)
 if(op===3){
  let j=0
  for(let col=0;col<k;col++)for(let i=col;i<src.length;i+=k){
   if(reverse)dst[i]=src[j++]
   else dst[j++]=src[i]
  }
 }else{
  const raw=reverse?dst:src
  dst.set(src.subarray(0,k))
  for(let i=k;i<src.length;i++){
   let p=raw[i-k]
   if(op===4&&i>=2*k)p=2*p-raw[i-2*k]
   dst[i]=op===2?src[i]^p:reverse?src[i]+p:src[i]-p
  }
 }
 return dst
}
// Fit an integer affine recurrence modulo 256 by maximizing exact matches.
// Unpredicted bytes are stored as indexed edits. Only the decoder uses this syntax.
function recipeFit(src){
 if(src.length<64)return null
 let best=null,loss=src.length
 for(const k of [1,2,3,4,8,12,16,24,32,64,128,256,512,1024,4096]){
  if(k*2>=src.length)continue
  const stop=Math.min(src.length,k+2048)
  for(const a of [0,1,2,3,5,7,13,17,31,255]){
   const h=new Uint16Array(256)
   let b=0
   for(let i=k;i<stop;i++){
    const d=(src[i]-a*src[i-k])&255
    h[d]++;if(h[d]>h[b])b=d
   }
   if(h[b]<.90*(stop-k))continue
   const edits=[]
   let prev=k-1
   for(let i=k;i<src.length;i++){
    if(src[i]===((a*src[i-k]+b)&255))continue
    edits.push(...recipeInts(i-prev),src[i]);prev=i
    if(edits.length>Math.min(loss,131072))break
   }
   if(edits.length>131072||edits.length+k>=loss)continue
   const data=recipeJoin([recipeInts(k,a,b),src.subarray(0,k),Uint8Array.from(edits)])
   if(data.length<loss){best=data;loss=data.length}
   if(loss<8)return best
  }
 }
 return best
}
// Online ridge regression. Train on measured program costs for small probes,
// then rank previously unmeasured one- and two-filter programs.
function recipeLearner(){
 const d=8,w=new Float64Array(d),P=new Float64Array(d*d)
 for(let i=0;i<d;i++)P[i*d+i]=500
 function predict(x){return x.reduce((s,v,i)=>s+v*w[i],0)}
 function train(x,y){
  const u=new Float64Array(d)
  for(let i=0;i<d;i++)for(let j=0;j<d;j++)u[i]+=P[i*d+j]*x[j]
  const scale=1+x.reduce((s,v,i)=>s+u[i]*v,0),e=y-predict(x)
  for(let i=0;i<d;i++){
   w[i]+=e*u[i]/scale
   for(let j=0;j<d;j++)P[i*d+j]-=u[i]*u[j]/scale
  }
 }
 return {predict,train}
}
function recipeFeatures(src){
 const h=new Uint32Array(256),n=src.length
 let run=0,alt=0,near=0,peak=0,entropy=0
 for(let i=0;i<n;i++){
  const v=src[i];h[v]++
  if(v===src[i-1])run++
  if(v===src[i-4])alt++
  if(v<8||v>=248)near++
 }
 for(const v of h)if(v){entropy-=v/n*Math.log2(v/n);peak=Math.max(v,peak)}
 return [1,entropy/8,run/n,alt/n,near/n,peak/n,h[0]/n,entropy*entropy/64]
}
function recipeEmit(n,codec,bytes,ops=[]){
 const ins=recipeInts(n,bytes.length,codec,ops.length,...ops.flat())
 return {ins,bytes,ops,codec,n,cost:ins.length+bytes.length}
}
async function recipePack(file,control=false,trace=null){
 const raw=new Uint8Array(await file.arrayBuffer()),name=new TextEncoder().encode(file.name)
 requireValid(raw.length>0&&raw.length<=recipeLimit&&name.length>0&&name.length<=2048)
 const z=await zstd(1048576,17),probe=await zstd(32768,5),model=recipeLearner()
 let trained=0,attempts=0
 async function region(src,rich=false){
  checkpoint()
  if(typeof window!=='undefined'){ui('result').textContent='Recipe search · '+attempts+' codec trials';await new Promise(r=>setTimeout(r,0))}
  const n=src.length
  let best=recipeEmit(n,0,src)
  function tryCode(c,data,ops=[]){
   attempts++
   const entry=recipeEmit(n,c,data,ops)
   if(entry.cost<best.cost)best=entry
   return entry
  }
  if(!n)return best
  const z0=tryCode(1,z(src))
  if(rich&&n>=64){
   if(n<=BLOCK)tryCode(2,mixBits(src))
   if(n<=524288)tryCode(3,await neural(src,2))
  }
  if(control||n<64)return best
  if(n>=4096){
   tryCode(6,recipeResidual(src))
   // Fit the residual context parameters against a sample, then test on all bytes.
   const sample=src.subarray(0,Math.min(n,32768))
   let winner=6,smallest=sample.length
   for(let c=6;c<=10;c++){
    const len=recipeResidual(sample,0,c).length
    if(len<smallest){smallest=len;winner=c}
   }
   if(winner!==6)tryCode(winner,recipeResidual(src,0,winner))
  }
  const fit=recipeFit(src)
  if(fit)tryCode(5,fit)
  if(best.cost<12)return best
  const test=src.subarray(0,Math.min(n,16384))
  if(!rich&&z0.cost>=n&&recipeFeatures(test)[1]>.997)return best
  const choices=[]
  const apply=(x,ops)=>ops.reduce((s,[op,k])=>recipeFilter(s,op,k,false),x)
  for(const k of [1,2,3,4,8,12,16,18,24,32,48,64,128,256,288,512,1024,2048]){
   if(k*2>=test.length)continue
   for(const op of [1,2,3,4]){
    if(op===3&&k===1)continue
    const ops=[[op,k]],sample=apply(test,ops),x=recipeFeatures(sample)
    const score=probe(sample).length/sample.length
    model.train(x,score);trained++
    choices.push({ops,score})
   }
  }
  choices.sort((a,b)=>a.score-b.score)
  const beam=[]
  for(const c of choices.slice(0,4)){
   const seed=apply(test,c.ops)
   for(const pair of [[1,1],[1,2],[2,1],[3,2],[3,4],[3,8],[3,16],[4,1]]){
    const sample=recipeFilter(seed,...pair,false),x=recipeFeatures(sample)
    beam.push({ops:[...c.ops,pair],x,estimate:model.predict(x)})
   }
  }
  beam.sort((a,b)=>a.estimate-b.estimate)
  for(const c of beam.slice(0,5)){
   const score=probe(apply(test,c.ops)).length/test.length
   model.train(c.x,score);trained++
   choices.push({...c,score})
  }
  choices.sort((a,b)=>a.score-b.score)
  for(const {ops} of choices.slice(0,rich?3:2)){
   const data=apply(src,ops)
   tryCode(1,z(data),ops)
   if(rich&&n<=BLOCK)tryCode(2,mixBits(data),ops)
  }
  return best
 }
 async function chunks(data,rich=false){
  const r=[]
  for(let i=0;i<data.length;i+=1048576)r.push(await region(data.subarray(i,i+1048576),rich))
  return r
 }
 let layout=0,args=[],records=[]
 const gg=raw.length>16384&&raw.length%4===0&&new DataView(raw.buffer).getUint32(0)===0x47475546
 const pair=gg&&quantPair(raw)
 let mp
 if(raw.length>16&&new DataView(raw.buffer).getUint32(4)===0x66747970){
  try{mp=mpSplit(raw)}catch{}
 }
 if(mp){
  layout=1
  const {meta,at,media,lanes}=mp
  const prefix=await region(meta,true)
  let score=Infinity
  for(const width of (control?[36]:[12,24,36,48,64])){
   const planes=[];permute(media,lanes,width,false,planes)
   if(planes.some((v,i)=>!(i%2)&&v.length>BLOCK))continue
   const trial=[prefix]
   for(let i=0;i<planes.length;i+=2){
    trial.push(await region(planes[i],true),recipeEmit(planes[i+1].length,0,planes[i+1]))
   }
   const cost=trial.reduce((s,v)=>s+v.cost,0)
   if(cost<score){score=cost;records=trial;args=[at,width]}
  }
  if(!records.length)layout=0
 }else if(pair){
  layout=2
  const {x,y,n}=pair,trans=quantTransform(raw,x,y,n,false)
  const width=quantLayout(trans,y,n,pair.width>0&&pair.width<=4096&&32*n%pair.width===0&&32*n>=256*pair.width?pair.width:0,false)
  args=[x,y,n,width]
  const split=Math.min(x,524288)
  records.push(await region(trans.subarray(0,split),true))
  const ends=control?[raw.length]:[x,x+n*2,x+n*18,y,y+2*n,y+34*n,raw.length]
  let last=split
  for(const end of ends){
   if(end>last)records.push(...await chunks(trans.subarray(last,end)))
   last=end
  }
 }else if(gg){
  layout=3
  const [from,to,len]=tiedRange(raw)
  args=[from,to,len]
  const src=recipeJoin([raw.subarray(0,to),raw.subarray(to+len)])
  let score=Infinity
  for(const split of new Set(control?[16384]:[16384,12288,32768,from])){
   if(split<64||split>=src.length||split>65536||split%4)continue
   const a=await region(src.subarray(0,split),true)
   const b=recipeEmit(src.length-split,4,floatStream(src.subarray(split)))
   if(a.cost+b.cost<score){score=a.cost+b.cost;records=[a,b]}
  }
  if(!records.length){layout=0;args=[]}
 }
 if(!layout)records=await chunks(raw)
 const header=recipeJoin([Uint8Array.of(84,70,73,49),recipeInts(name.length),name,recipeInts(raw.length,layout,...args,records.length)])
 const body=new Blob([header,await crypto.subtle.digest('SHA-256',raw),...records.flatMap(r=>[r.ins,r.bytes])])
 if(trace)Object.assign(trace,{layout,args,trained,attempts,overhead:body.size+32-records.reduce((s,r)=>s+r.bytes.length,0),plan:records.map(r=>[r.n,r.codec,r.ops,r.bytes.length])})
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function recipeRestore(blob){
 requireValid(blob.size>=42&&blob.size<=recipeLimit+65536)
 const all=new Uint8Array(await blob.arrayBuffer()),body=all.subarray(0,-32)
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',body))
 requireValid(hash.every((v,i)=>v===all[body.length+i])&&new DataView(body.buffer).getUint32(0)===0x54464931)
 let p=4
 function read(){
  let value=0
  for(let i=0;i<5;i++){
   requireValid(p<body.length)
   const b=body[p++];value+=(b&127)*2**(7*i)
   if(b<128){requireValid(value<=0x7fffffff);return value}
  }
  requireValid(false)
 }
 function take(n){requireValid(p+n<=body.length);p+=n;return body.subarray(p-n,p)}
 const nl=read();requireValid(nl>0&&nl<=2048)
 const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(take(nl))
 const size=read(),layout=read()
 requireValid(size>0&&size<=recipeLimit&&layout<=3)
 const args=Array.from({length:[0,2,4,3][layout]},read),count=read()
 requireValid(count>=1&&count<=64)
 const originalHash=take(32),plan=[]
 const parts=[],z=await zstd(1048576,17)
 let total=0
 for(let r=0;r<count;r++){
  checkpoint()
  const n=read(),m=read(),codec=read(),depth=read()
  requireValid((total+=n)<=size&&depth<=2&&codec<=10)
  const ops=[]
  for(let i=0;i<depth;i++){
   const op=read(),stride=read()
   requireValid(op>=1&&op<=4&&stride>=1&&stride<=Math.min(4096,n))
   ops.push([op,stride])
  }
  const end=p+m
  requireValid(end<=body.length)
  let data
  if(codec===5){
   const k=read(),a=read(),b=read()
   requireValid(k>0&&k<=Math.min(4096,n)&&a<256&&b<256)
   data=new Uint8Array(n);data.set(take(k))
   let prev=k-1
   while(p<end){
    const gap=read()
    requireValid(gap>0&&prev+gap<n&&p<end)
    for(let i=prev+1;i<prev+gap;i++)data[i]=a*data[i-k]+b
    prev+=gap;data[prev]=body[p++]
   }
   for(let i=prev+1;i<n;i++)data[i]=a*data[i-k]+b
  }else{
   const coded=take(m)
   if(!codec){requireValid(n===m);data=coded}
   else{
    requireValid(m>=4&&n>0)
    if(codec===1){requireValid(m<=1048576&&n<=1048576);data=z(coded,n)}
    if(codec===2){requireValid(n<=BLOCK);data=mixBits(coded,n)}
    if(codec===3){requireValid(n<=524288);data=await neural(coded,2,n)}
    if(codec>=6){requireValid(n<=1048576);data=recipeResidual(coded,n,codec)}
    if(codec===4){requireValid(n%4===0);data=floatStream(coded,n)}
   }
  }
  requireValid(p===end&&data.length===n)
  for(const [op,k] of ops.reverse())data=recipeFilter(data,op,k,true)
  plan.push([n,codec,ops.reverse(),m])
  parts.push(data)
 }
 requireValid(p===body.length)
 let raw
 if(layout===1){
  const [at,width]=args,meta=parts.shift(),len=size-meta.length-8
  requireValid(total+8===size&&at<=meta.length&&meta.length<=BLOCK&&len>0&&width>=1&&width<=64)
  const lanes=mpLayout(meta,at,len,true)
  requireValid(parts.length===lanes.length*2)
  const media=permute({length:len},lanes,width,true,parts)
  const tag=Uint8Array.of(0,0,0,0,109,100,97,116)
  new DataView(tag.buffer).setUint32(0,len+8)
  raw=recipeJoin([meta.subarray(0,at),tag,media,meta.subarray(at)])
 }else if(layout===3){
  const [from,to,len]=args
  requireValid(total+len===size&&from+len<=to&&to<=total)
  raw=new Uint8Array(size);raw.set(recipeJoin(parts))
  raw.copyWithin(to+len,to,total);raw.copyWithin(to,from,from+len)
 }else{
  requireValid(total===size)
  raw=recipeJoin(parts)
  if(layout===2){
   const [x,y,n,width]=args
   requireValid(n>=256&&x+n*18<=y&&y+n*34<=size&&(!width||(width<=4096&&32*n%width===0&&32*n>=256*width)))
   quantLayout(raw,y,n,width,true)
   raw=quantTransform(raw,x,y,n,true)
  }
 }
 const rebuiltHash=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
 requireValid(rebuiltHash.every((b,i)=>originalHash[i]===b))
 return {listing:recipeListing({layout,args,plan,overhead:blob.size-plan.reduce((s,r)=>s+r[3],0)},true),files:[new File([raw],name)],count:1,unique:1,logical:size,solid:'Recipe · '+count+' records',codecs:[]}
}
// Adapt a compact residual distribution to the recent run of predictable bytes.
function recipeResidual(input,length=0,mode=6){
 const shift=[3,2,4,3,5][mode-6],gain=[4,4,4,16,1][mode-6]
 const reading=length!==0,n=length||input.length
 const out=new Uint8Array(n),stats=new Uint16Array(256*2*32)
 let lo=0,hi=0xffffffff,code=0,pos=0,activity=0
 function read(){requireValid(pos<input.length);return input[pos++]}
 if(reading)for(let k=0;k<4;k++)code=code*256+read()
 for(let i=0;i<n;i++){
  const group=Math.min(31,activity>>(shift+1))
  let prefix=1
  for(let bit=7;bit>=0;bit--){
   const j=512*group+prefix*2,a=stats[j],b=stats[j+1]
   const mid=lo+Math.floor((hi-lo)*(2*b+1)/(2*a+2*b+2))
   const one=reading?Number(code<=mid):(input[i]>>>bit)&1
   if(one)hi=mid
   else lo=mid+1
   while((lo>>>24)===(hi>>>24)){
    if(reading)code=((code<<8)|read())>>>0
    else{
     if(pos+4>=n)return input
     out[pos++]=lo>>>24
    }
    lo=(lo<<8)>>>0
    hi=((hi<<8)|255)>>>0
   }
   if(a+b>=8192){stats[j]>>=1;stats[j+1]>>=1}
   stats[j+one]++
   prefix=prefix*2+one
  }
  const v=prefix&255
  activity=activity-(activity>>shift)+Math.min(64,Math.min(v,256-v)*gain)
  if(reading)out[i]=v
 }
 if(reading){requireValid(pos===input.length&&code===lo);return out}
 if(pos+4>=n)return input
 new DataView(out.buffer).setUint32(pos,lo)
 return out.slice(0,pos+4)
}
function recipeListing(t,won){
 const names=['Literal','Zstandard','Bit mixer','Online predictor','Float words','Affine rule + edits','Adaptive residual']
 const filters=['','Add lag','XOR lag','Interleave','Second difference']
 const lines=[won?'Selected recipe':'Trial only · earlier archive was smaller or tied',
  t.trained===undefined?'Decoded and checked':t.trained+' search observations · '+t.attempts+' codec trials',
  t.overhead+' B for framing, instructions, filename and two checksums','']
 for(const [i,[n,c,ops,m]] of t.plan.entries()){
  const steps=[c>=6?names[6]+' #'+(c-5):names[c],...ops.slice().reverse().map(([op,k])=>filters[op]+' '+k)]
  lines.push((i+1)+'. '+steps.join(' → ')+' · '+m+' B → '+n+' B')
 }
 const [a,b,c,d]=t.args
 lines.push('',[
  'Join records',
  'Restore MP4 sample order · offset '+a+' · width '+b,
  'Rebuild paired tensors · offsets '+a+', '+b+' · '+c+' blocks · row '+d,
  'Copy '+c+' bytes from '+a+' to '+b
 ][t.layout])
 return lines.join('\n')
}
