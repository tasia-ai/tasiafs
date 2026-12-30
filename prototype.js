// Blood owns byte comparison and the codec. The host owns the block index and I/O.
const BLOCK=262144, FRAME_LIMIT=32*1024*1024
const requireValid=ok=>{if(!ok) throw Error('Invalid, damaged or oversized TasiaFS volume.')}
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
async function engine(){
 const {instance:{exports:e}}=await WebAssembly.instantiate(Uint8Array.from(atob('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'),c=>c.charCodeAt(0)))
 e.__wasm_call_ctors()
 const a=e.blood_alloc(BLOCK,16), b=e.blood_alloc(BLOCK,16)
 requireValid(a && b)
 return (op,x,y)=>{
  const mem=new Uint8Array(e.memory.buffer)
  mem.set(x,a)
  if(op==='stride'||op==='integrate'){
   requireValid(e.tfs_stride(a,x.length,b,x.length,y,Number(op==='integrate'))===x.length)
   return new Uint8Array(e.memory.buffer,b,x.length).slice()
  }
  if(op==='delta'){
   mem.set(y,b)
   requireValid(e.tfs_delta(a,x.length,b,y.length)===y.length)
   return new Uint8Array(e.memory.buffer,b,y.length).slice()
  }
  if(op==='equal'){mem.set(y,b);return e.tfs_equal(a,x.length,b,y.length)}
  const n=op==='pack'?e.tfs_pack(a,x.length,b,BLOCK):e.tfs_unpack(a,x.length,b,y)
  requireValid(n>=0 && (op==='pack'||n===y))
  return n?new Uint8Array(e.memory.buffer,b,n).slice():x
 }
}
// Gear rolling hash. Optional boundaries resynchronize after insertions.
async function* split(file,adaptive){
 const bytes=new Uint8Array(await file.arrayBuffer())
 let start=0,h=0
 for(let i=0;i<bytes.length;i++){
  if(adaptive)h=((h<<1)+Math.imul((bytes[i]+1)*2654435761,bytes[i]+137))|0
  const n=i-start+1
  if(n===BLOCK||i+1===bytes.length||(adaptive&&n>=65536&&(h>>>15)===0)){
   yield bytes.subarray(start,i+1)
   start=i+1
   h=0
  }
 }
}
// TFP2: u16 counts, u32 lengths, u8 codec, UTF-8 filenames, u16 references.
function directory(blocks,entries){
 const buf=new Uint8Array(262144),view=new DataView(buf.buffer)
 let pos=0
 function put(n,w=2){view['setUint'+w*8](pos,n,true);pos+=w}
 put(blocks.length);put(entries.length)
 for(const [n,m,c] of blocks){put(n,4);put(m,4);put(c,1)}
 for(const [name,ids] of entries){
  const bytes=new TextEncoder().encode(name)
  put(bytes.length);buf.set(bytes,pos);pos+=bytes.length
  put(ids.length);ids.forEach(id=>put(id))
 }
 return buf.slice(0,pos)
}
function parseDirectory(buf){
 const view=new DataView(buf.buffer,buf.byteOffset,buf.length)
 let pos=0
 function get(w=2){const n=view['getUint'+w*8](pos,true);pos+=w;return n}
 const count=get(),files=get()
 requireValid(count<=640&&files>0&&files<=128)
 const blocks=Array.from({length:count},()=>[get(4),get(4),get(1)])
 const entries=Array.from({length:files},()=>{
  const length=get()
  const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf.subarray(pos,pos+length))
  pos+=length
  const refs=get()
  requireValid(refs<=640)
  return [name,Array.from({length:refs},()=>get())]
 })
 requireValid(pos===buf.length)
 return [blocks,entries]
}
async function packFrame(files,core,z,adaptive=false,deep=false){
 let baseline=0
 const originals=[], perPosition=new Map()
 const table=new Map(),blocks=[],entries=[],payload=[]
 requireValid(files.length && files.length<=128 && files.reduce((s,f)=>s+f.size,0)<=FRAME_LIMIT)
 for(const file of files){
  const ids=[]
  for await(const data of split(file,adaptive)){
   checkpoint()
   ui('result').textContent=segmentLabel+'Packing '+(entries.length+1)+' / '+files.length+' · block '+(ids.length+1)
   if(deep||ui("maximum").checked||ids.length%8===0)await new Promise(resolve=>setTimeout(resolve,0))
   const key=await digest(data)
   let item=table.get(key)
   if(item && core('equal',item.data,data)){ids.push(item.id);continue}
   table.set(key,{data,id:blocks.length})
   ids.push(blocks.length)
   let encoded=core('pack',data),codec=encoded===data?0:1
   const compressed=z(data)
   if(compressed.length<encoded.length){encoded=compressed;codec=2}
   baseline+=encoded.length
   // First block at this position in a previous file. No forward references.
   const pos=ids.length-1,base=perPosition.get(pos)
   if(base!==undefined && originals[base].length===data.length && encoded.length>2){
    const ref=originals[base]
    let matches=0
    for(let i=0;i<64;i++) {
     const k=Math.floor((i+((i*37+13)%64+0.5)/64)*data.length/64)
     if(ref[k]===data[k])matches++
    }
    if(matches>=8){
     const patch=z(core('delta',ref,data))
     if(patch.length+2<encoded.length){
      encoded=new Uint8Array(patch.length+2)
      new DataView(encoded.buffer).setUint16(0,base,true)
      encoded.set(patch,2);codec=3
     }
    }
   }
   if(base===undefined)perPosition.set(pos,blocks.length)
   originals.push(data)
   if(deep && encoded.length>4){
    const mixed=mixBits(data)
    if(mixed.length<encoded.length){encoded=mixed;codec=4}
   }
   if(ui('gguf').checked && encoded.length>modelSize+4){
    const trained=markov(data)
    if(trained.length<encoded.length){encoded=trained;codec=5}
   }
   const extra=universal(data,core,z,encoded.length,ui('maximum').checked)
   if(extra){encoded=extra.payload;codec=extra.codec}
   if(ui('maximum').checked&&encoded.length>64){
    const candidate=extended(data)
    if(candidate.length<encoded.length){encoded=candidate;codec=11}
   }
   blocks.push([data.length,encoded.length,codec])
   payload.push(encoded)
  }
  entries.push([file.name,ids])
 }
 const header=directory(blocks,entries)
 requireValid(header.length<=262144)
 const prefix=new Uint8Array([84,70,80,blocks.some(b=>b[2]===11)?56:54,0,0,0,0])
 new DataView(prefix.buffer).setUint32(4,header.length,true)
 const body=new Blob([prefix,header,...payload])
 return {archive:new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())]),baseline:baseline+header.length+40}
}
async function restoreFrame(blob,core,z){
 requireValid(blob.size>=40 && blob.size<=FRAME_LIMIT+262184)
 const all=new Uint8Array(await blob.arrayBuffer()),body=all.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),all.subarray(-32)))
 const view=new DataView(body.buffer)
 const version=view.getUint32(0)
 requireValid(version===0x54465031||version===0x54465032||version===0x54465033||version===0x54465034||version===0x54465036||version===0x54465038)
 let offset=8+view.getUint32(4,true)
 requireValid(offset<=262152 && offset<=body.length)
 const [blocks,entries]=version!==0x54465031?parseDirectory(body.subarray(8,offset)):JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body.subarray(8,offset)))
 requireValid(Array.isArray(blocks)&&blocks.length<=640&&Array.isArray(entries)&&entries.length>0&&entries.length<=128)
 let size=0,logical=0,count=0
 const chunks=[]
 for(const [n,m,tag] of blocks){
  checkpoint()
  let c=tag
  if(version===0x54465031)c=m===n?0:1
  requireValid(c===0?m===n:(c===1||c===2||(version>=0x54465033&&(c===3||c===4)||(version>=0x54465034&&c===5)||(version>=0x54465036&&Number.isInteger(c)&&c>=6&&c<=(version===0x54465038?11:10))))&&m<n)
  requireValid(Number.isInteger(n)&&Number.isInteger(m)&&m>0&&m<=n&&n<=BLOCK&&(size+=n)<=FRAME_LIMIT&&offset+m<=body.length)
  const data=body.subarray(offset,offset+m)
  offset+=m
  if(c>=6){
   await new Promise(resolve=>setTimeout(resolve,0))
   chunks.push(c===11?extended(data,n):decodeUniversal(c,data,n,core,z))
  }else if(c===3){
   requireValid(m>2)
   const ref=chunks[data[0]+256*data[1]]
   requireValid(ref && ref.length===n)
   chunks.push(core('delta',ref,z(data.subarray(2),n)))
  }else if(c===5){chunks.push(markov(data,n))
  }else if(c===4){
   await new Promise(resolve=>setTimeout(resolve,0))
   chunks.push(mixBits(data,n))
  }else chunks.push(c===0?data:c===2?z(data,n):core('unpack',data,n))
 }
 requireValid(offset===body.length)
 const files=entries.map(([name,ids])=>{
  requireValid(typeof name==='string'&&name.length>0&&name.length<=512&&Array.isArray(ids)&&(count+=ids.length)<=640)
  return new File(ids.map(id=>{
   requireValid(Number.isInteger(id)&&id>=0&&id<chunks.length&&(logical+=chunks[id].length)<=FRAME_LIMIT)
   return chunks[id]
  }),name)
 })
 return {files,logical,count,unique:chunks.length,codecs:blocks.map(([n,m,c])=>version===0x54465031?(m===n?0:1):c)}
}
const ui=id=>document.getElementById(id)
let links=[]
function download(file,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(file)
 links.push(link.href)
 link.download=name.replace(/[\\/\x00-\x1f]/g,'_')
 link.textContent='↓ '+name
 ui('downloads').append(link)
}
async function run(files,opening=false){
 const buttons=document.querySelectorAll('#demo button,#demo input,#demo select')
 buttons.forEach(b=>b.disabled=true)
 segmentLabel=''
 cancelled=false
 ui('stop').hidden=false
 ui('stop').disabled=false
 ui('stop').onclick=()=>{cancelled=true;ui('result').textContent='Cancelling…'}
 links.forEach(url=>URL.revokeObjectURL(url));links=[]
 ui('downloads').replaceChildren()
 ui('metrics').hidden=true
 ui('program').hidden=true
 ui('result').textContent='Checking blocks…'
 try{
  if(typeof files==='function')files=await files()
  checkpoint()
  const core=await engine(),z=await zstd()
  let {archive,baseline,comparison=""}=opening?{archive:files[0]}:await pack(files,core,z,ui("adaptive").checked,ui("deep").checked)

  if(!opening&&files.length===1&&ui('mp4').checked){
   const model=ui('ai').value
   const trials=model==='0'||files[0].size>AI_LIMIT?[]:model==='both'?[2,32]:[model==='32'?32:2]
   const candidate=await mpEncode(files[0],z,ui('deep').checked||model==='both',trials)
   if(candidate){
    comparison='Standard archive · '+archive.size.toLocaleString('en-US')+' bytes. MP4 layout · '+candidate.size.toLocaleString('en-US')+' bytes.'
    if(candidate.size<archive.size)archive=candidate
   }
  }
  if(!opening&&ui('ai').value!=='0'){
   const report=['Best before full-file trials '+archive.size.toLocaleString('en-US')+' B']
   const total=files.reduce((n,f)=>n+f.size,0)
   const eligible=total<=AI_LIMIT
   const smart=ui('ai').value==='smart'
   const movie=files.length===1&&await files[0].slice(4,8).text()==='ftyp'
   const gg=eligible&&files.length===1&&files[0].size>=16388&&files[0].size%4===0&&await files[0].slice(0,4).text()==='GGUF'
   function compare(label,candidate){
    report.push(label+' '+candidate.size.toLocaleString('en-US')+' B')
    if(candidate.size<archive.size)archive=candidate
   }
   if(!eligible)report.push('AI skipped above 32 MiB')
   else if(smart&&!gg&&(movie||total>2097152))report.push('Smart skipped general prediction')
   else for(const mib of ui('ai').value==='both'?[2,32]:[smart?2:Number(ui('ai').value)]){
    checkpoint()
    if(!smart||!gg)compare(mib+' MiB',await aiPack(files,mib))
    if(gg){
     const q=await quantPack(files[0],mib)
     if(q)compare('Q4/Q8 '+mib+' MiB',q)
     if(!smart||!q)compare('GGUF '+mib+' MiB',await floatPack(files[0],mib))
    }
   }
   comparison=[comparison.replace(/\.$/,''),...report].filter(Boolean).join(' · ')
  }
  if(!opening&&ui('recipes').checked&&files.length===1&&files[0].size>0&&files[0].size<=recipeLimit){
   ui('result').textContent='Searching reconstruction programs…'
   const trace={}
   const candidate=await recipePack(files[0],false,trace)
   const won=candidate.size<archive.size
   comparison+=' · Recipe '+candidate.size.toLocaleString('en-US')+' B · '+(won?'selected':'retained earlier winner')
   ui('listing').textContent=recipeListing(trace,won)
   ui('program').hidden=false
   if(won)archive=candidate
  }
  const out=['TFM5','TFM9'].includes(await archive.slice(0,4).text()) ?await mpDecode(archive,core,z):await restore(archive,core,z)
  if(opening&&out.listing){ui('listing').textContent=out.listing;ui('program').hidden=false}
  if(!opening){
   requireValid(files.length===out.files.length)
   for(let i=0;i<files.length;i++){
    requireValid(files[i].name===out.files[i].name && await sameBytes(files[i],out.files[i]))
   }
   checkpoint()
   download(archive,'TasiaFS.tfs')
  }
  ui('result').textContent=(opening?'Checksum verified':'Round trip verified')+' · '+out.logical.toLocaleString('en-US')+' bytes → '+archive.size.toLocaleString('en-US')+' bytes on disk · '+out.unique+' unique blocks out of '+out.count
  if(out.mp4)ui('result').textContent=ui('result').textContent.split(' on disk')[0]+' on disk · MP4 tracks · '+out.mp4+' samples'
  if(out.solid&&out.files.length===1)ui('result').textContent=ui('result').textContent.split(' on disk')[0]+' on disk · 1 file'
  if(out.solid&&out.files.length>1)ui('result').textContent=ui('result').textContent.split(' on disk')[0]+' on disk · '+out.files.length+' files in one shared stream'
  const diff=out.logical-archive.size
  ui('metrics').hidden=false
  ui('gain').textContent=out.logical?(diff<0?'Grew by ':'Saved ')+(100*Math.abs(diff)/out.logical).toFixed(3)+'%':'Empty volume'
  ui('sizes').textContent=Math.abs(diff).toLocaleString('en-US')+' bytes '+(diff<0?'added':'saved')
  ui('comparison').textContent=comparison?comparison:opening?'':'Same blocks with 0.2 codecs · '+baseline.toLocaleString('en-US')+' bytes. Extra savings · '+(baseline-archive.size).toLocaleString('en-US')+' bytes.'
  ui('fill').style.width=Math.min(100,100*archive.size/(out.logical||1))+'%'
  ui('fill').style.background=diff<0?'#ffa087':'var(--a)'
  ui('methods').textContent=out.solid?out.solid:['Raw','RLE','Zstd','Delta','Mixer','GGUF','Stride','Context','BWT-Zstd','BWT-Context','Decimal','Extended','AI 2 MiB','AI 32 MiB'].map((name,i)=>name+' '+out.codecs.filter(x=>x===i).length).join(' / ')
  out.files.forEach(f=>download(f,f.name))
 }catch(err){ui('result').textContent='Could not process files. '+err.message}
 finally{ui("stop").hidden=true;buttons.forEach(b=>b.disabled=false)}
}
ui('sample').onclick=()=>{
 ui('maximum').checked=false
 const common=new Uint8Array(BLOCK).fill(65)
 run([new File([common,common],'original.bin'),new File([common,new Uint8Array(BLOCK).fill(66)],'edited.bin')])
}
for(const id of ['choose','openVolume'])ui(id).onchange=e=>{
 const files=Array.from(e.target.files)
 e.target.value=''
 if(files.length)run(files,id==='openVolume')
}

function noise(n){
 let seed=1234567
 return Uint8Array.from({length:n},()=>{
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
  return seed&255
 })
}
ui('snap').onclick=()=>{
 ui('maximum').checked=false
 ui('gguf').checked=false
 ui('adaptive').checked=false;ui('deep').checked=false
 const master=noise(BLOCK*4)
 run(Array.from({length:16},(_,i)=>{
  const data=master.slice()
  for(let k=0;k<data.length;k+=4096)data[k+i]^=i+1
  return new File([data],'snapshot-'+i+'.bin')
 }))
}
ui('sensor').onclick=()=>{
 ui('gguf').checked=false
 ui('adaptive').checked=false;ui('deep').checked=true
 const bytes=noise(BLOCK)
 for(let i=0;i<bytes.length;i++)bytes[i]&=31
 run([new File([bytes],'sensor.bin')])
}
ui('telemetry').onclick=()=>{
 ui('gguf').checked=true;ui('deep').checked=false;ui('adaptive').checked=false
 const data=noise(BLOCK)
 let last=0
 for(let i=0;i<data.length;i++){
  if(data[i]<224)data[i]=last^(1<<(data[i]&7))
  last=data[i]
 }
 run([new File([data],'transitions.bin')])
}
ui('big').onclick=()=>{
 ui('maximum').checked=false
 ui('adaptive').checked=false;ui('gguf').checked=false;ui('deep').checked=false
 const segment=new Blob([noise(SEGMENT)])
 run([new File(Array(4).fill(segment),'four-segments.bin')])
}

ui('multi').onclick=()=>{
 ui('maximum').checked=true;ui('gguf').checked=true;ui('deep').checked=false;ui('adaptive').checked=false
 const points=new Uint8Array(240000),v=new DataView(points.buffer)
 for(let i=0;i<20000;i++){
  v.setUint32(i*12,i,true);v.setUint32(i*12+4,3*i+1,true);v.setUint32(i*12+8,19*i+7,true)
 }
 const csv=['time,sensor,temperature,load\n']
 for(let i=0;i<12000;i++)csv.push([i,i%113,2000+Math.floor(i/37),i*7919%10000].join(',')+'\n')
 run([new File([points],'points.bin'),new File(csv,'measurements.csv'),new File([noise(32768)],'noise.bin')])
}

ui('project').onclick=()=>{
 ui('shared').checked=true;ui('maximum').checked=true
 ui('adaptive').checked=false;ui('gguf').checked=true;ui('deep').checked=false
 run(async()=>{
  ui('result').textContent='Loading public source files…'
  return Promise.all(['collection.js','learned.js','universal.js','model.js','large.js','predictor.js'].map(async name=>{
   const embedded=document.getElementById('src-'+name)
   if(embedded)return new File([embedded.textContent],name)
   const response=await fetch(name,{credentials:'omit'})
   if(!response.ok)throw Error('Source demo requires a connection to this site.')
   return new File([await response.blob()],name)
  }))
 })
}
const dropTarget=ui('drop')
dropTarget.ondragover=e=>{e.preventDefault();dropTarget.classList.add('over')}
dropTarget.ondragleave=()=>dropTarget.classList.remove('over')
dropTarget.ondrop=e=>{
 e.preventDefault()
 dropTarget.classList.remove('over')
 const files=Array.from(e.dataTransfer.files)
 if(files.length&&!ui('choose').disabled)run(files,files.length===1&&/\.tfs$/i.test(files[0].name))
}
