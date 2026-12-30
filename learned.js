// TFC7. Fixed-point logistic mixing of bit counts from nested byte histories.
// Tables round log2 counts and sigmoid probabilities to exact integers.
function learned(input,length=0){
 const read=length>0,n=length||input.length
 const out=new Uint8Array(n),counts=new Uint8Array(1<<24)
 const indices=new Int32Array(12),features=new Int32Array(12),hashes=new Uint32Array(12)
 const weights=new Int32Array(12*8*12).fill(48)
 const logs=Int32Array.from({length:256},(_,i)=>Math.round(32*Math.log2(i+.08)))
 const sigmoid=Int32Array.from({length:1025},(_,i)=>Math.max(1,Math.min(65535,Math.round(65536/(1+2**((512-i)/32))))))
 let low=0,high=0xffffffff,code=0,pos=0
 if(read){
  requireValid(input.length>=4)
  code=new DataView(input.buffer,input.byteOffset).getUint32(0);pos=4
 }
 const buffer=read?out:input,positions=new Int32Array(1<<19)
 let match=-1,run=0
 for(let i=0;i<n;i++){
  const hash=(Math.imul(hashes[4],0x9e3779b1)>>>13)
  if(match<0&&positions[hash])match=positions[hash]-1
  positions[hash]=i+1
  const prediction=match<0?-1:buffer[match]
  let matching=match>=0
  let prefix=1
  for(let bit=7;bit>=0;bit--){
   let confidence=0
   for(let j=0;j<11;j++){
    const slot=j===0?prefix:j===1?256+(hashes[1]&255)*256+prefix:
     66048+((Math.imul((hashes[j]^(hashes[j]>>>16))+prefix*16777619+j*127,0x9e3779b1)>>>0)%8322560)
    const k=indices[j]=slot*2
    const a=counts[k],b=counts[k+1]
    features[j]=logs[b]-logs[a]
    if(j<=7&&a+b>0)confidence=j
   }
   features[11]=matching?((prediction>>bit)&1?1:-1)*Math.min(384,96+run*6):0
   const w=(bit*12+(matching?run>=12?11:run>=3?10:9:Math.min(8,confidence)))*12
   let sum=0
   for(let j=0;j<12;j++)sum+=weights[w+j]*features[j]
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
   for(let j=0;j<12;j++){
    weights[w+j]=Math.min(768,Math.max(-512,weights[w+j]+Math.round(error*features[j]/786432)))
    if(j===11)continue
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
  hashes[10]=i>=3?buffer[i-3]:0
  hashes[9]=i>=1?buffer[i-1]:0
  hashes[8]=value>32?Math.imul(hashes[8],31)+value:0
  for(let j=7;j>=2;j--)hashes[j]=Math.imul(hashes[j-1]+1,1000003)+value
  hashes[1]=value
 }
 if(read){requireValid(pos===input.length&&code===low);return out}
 if(pos+4>=n)return input
 new DataView(out.buffer).setUint32(pos,low)
 return out.slice(0,pos+4)
}

