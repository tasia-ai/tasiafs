// TFP3 codec 4. A single online neuron mixes three bit contexts.
// Integer state resets per block. The encoder and decoder learn in lockstep.
function mixBits(input, length=0){
 const reading=length!==0, n=length||input.length
 const out=new Uint8Array(n), p=new Uint16Array(131328).fill(2048)
 const weights=new Int32Array(24).fill(128)
 let lo=0,hi=0xffffffff,code=0,pos=0,history=0
 function read(){requireValid(pos<input.length);return input[pos++]}
 if(reading)for(let k=0;k<4;k++)code=code*256+read()
 for(let i=0;i<n;i++){
  let prefix=1
  for(let bit=7;bit>=0;bit--){
   const a=prefix,b=256+((history&255)<<8)+prefix
   const c=65792+(((history*40503)^prefix)&65535)
   const x=p[a]-2048,y=p[b]-2048,z=p[c]-2048,w=bit*3
   const score=weights[w]*x+weights[w+1]*y+weights[w+2]*z
   const prob=p[a]<33?1:p[a]>4063?4095:2048+Math.trunc(2047*score/(524288+Math.abs(score)))
   const mid=lo+Math.floor((hi-lo)*prob/4096)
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
   const target=one*4096,error=target-prob
   weights[w]=Math.max(-8192,Math.min(8192,weights[w]+Math.trunc(error*x/524288)))
   weights[w+1]=Math.max(-8192,Math.min(8192,weights[w+1]+Math.trunc(error*y/524288)))
   weights[w+2]=Math.max(-8192,Math.min(8192,weights[w+2]+Math.trunc(error*z/524288)))
   p[a]+=Math.trunc((target-p[a])/32)
   p[b]+=Math.trunc((target-p[b])/16)
   p[c]+=Math.trunc((target-p[c])/8)
   prefix=prefix*2+one
  }
  history=((history<<8)|(prefix&255))&65535
  if(reading)out[i]=prefix&255
 }
 if(reading){requireValid(pos===input.length&&code===lo);return out}
 if(pos+4>=n)return input
 new DataView(out.buffer).setUint32(pos,lo)
 return out.slice(0,pos+4)
}
