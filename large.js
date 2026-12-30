let segmentLabel=''
let cancelled=false
function checkpoint(){
 if(cancelled)throw Error('Cancelled.')
}
const SEGMENT=16*1024*1024
async function sameBytes(a,b){
 if(a.size!==b.size)return false
 for(let i=0;i<a.size;i+=SEGMENT){
  checkpoint()
  if(await digest(await a.slice(i,i+SEGMENT).arrayBuffer())!==await digest(await b.slice(i,i+SEGMENT).arrayBuffer()))return false
 }
 return true
}
async function pack(files,core,z,adaptive,deep){
 const normal=await standardPack(files,core,z,adaptive,deep)
 if(files.length<2||files.reduce((s,f)=>s+f.size,0)>SOLID_LIMIT||!ui('shared').checked)return normal
 ui('result').textContent='Comparing cross-file dictionaries…'
 const solid=await solidPack(files,ui('maximum').checked)
 const comparison='Separate blocks · '+normal.archive.size.toLocaleString('en-US')+' bytes. Shared history · '+solid.size.toLocaleString('en-US')+' bytes.'
 return {...normal,comparison,normalSize:normal.archive.size,solidSize:solid.size,archive:solid.size<normal.archive.size?solid:normal.archive}
}
async function standardPack(files,core,z,adaptive,deep){
 if(files.reduce((s,f)=>s+f.size,0)<=FRAME_LIMIT)return packFrame(files,core,z,adaptive,deep)
 requireValid(files.length<=128)
 const parts=[],manifest=[],seen=new Map()
 let baseline=0
 for(const file of files){
  const frames=[]
  for(let i=0;i<file.size;i+=SEGMENT){
   segmentLabel='File '+(manifest.length+1)+' · segment '+(frames.length+1)+' / '+Math.ceil(file.size/SEGMENT)+' · '
   ui('result').textContent=segmentLabel+'Checking…'
   const part=new File([file.slice(i,i+SEGMENT)],'part')
   checkpoint()
   const key=await digest(await part.arrayBuffer())
   const prior=seen.get(key)
   if(prior&&await sameBytes(part,prior.part)){
    frames.push([0,prior.index])
    continue
   }
   seen.set(key,{part,index:parts.length})
   const result=await packFrame([part],core,z,adaptive,deep)
   frames.push([result.archive.size,await digest(await result.archive.arrayBuffer())])
   parts.push(result.archive)
   baseline+=result.baseline
  }
  manifest.push([file.name,file.size,frames])
 }
 const header=new TextEncoder().encode(JSON.stringify(manifest))
 requireValid(header.length<=16777216)
 const prefix=new Uint8Array([84,70,83,66,0,0,0,0])
 new DataView(prefix.buffer).setUint32(4,header.length,true)
 return {archive:new Blob([prefix,header,await crypto.subtle.digest('SHA-256',header),...parts]),baseline:baseline+40+header.length}
}
async function restore(blob,core,z){
 const magic=await blob.slice(0,4).text()
 if(magic==='TFI1')return recipeRestore(blob)
 if(magic==='TFA9')return aiRestore(blob,core)
 if(magic==='TFG9')return floatRestore(blob,core)
 if(magic==='TFQ9')return quantRestore(blob,core)
 if(magic==='TFC7'||magic==='TFC8')return solidRestore(blob,core)
 if(magic!=='TFSB')return restoreFrame(blob,core,z)
 const len=new DataView(await blob.slice(4,8).arrayBuffer()).getUint32(0,true)
 let offset=40+len
 requireValid(len<=16777216&&offset<=blob.size)
 const header=await blob.slice(8,8+len).arrayBuffer()
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',header)),new Uint8Array(await blob.slice(8+len,offset).arrayBuffer())))
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(header))
 requireValid(Array.isArray(manifest)&&manifest.length>0&&manifest.length<=128)
 const files=[],codecs=[],decoded=[]
 let logical=0,count=0,unique=0
 for(const [name,size,frames] of manifest){
  requireValid(typeof name==='string'&&name.length>0&&name.length<=512&&Number.isSafeInteger(size)&&size>=0&&Array.isArray(frames)&&frames.length===Math.ceil(size/SEGMENT))
  const parts=[]
  for(const [length,hash] of frames){
   checkpoint()
   ui('result').textContent='Restoring segment '+(parts.length+1)+' / '+frames.length
   if(length===0){
    requireValid(Number.isInteger(hash)&&hash>=0&&hash<decoded.length)
    const prior=decoded[hash]
    requireValid(prior.file.size===Math.min(SEGMENT,size-parts.length*SEGMENT))
    parts.push(prior.file)
    logical+=prior.file.size;count+=prior.count
    continue
   }
   requireValid(Number.isInteger(length)&&length>=40&&length<=SEGMENT+262184&&offset+length<=blob.size)
   const frame=blob.slice(offset,offset+length)
   offset+=length
   requireValid(await digest(await frame.arrayBuffer())===hash)
   const out=await restoreFrame(frame,core,z)
   requireValid(out.files.length===1&&out.logical===Math.min(SEGMENT,size-parts.length*SEGMENT))
   decoded.push({file:out.files[0],count:out.count})
   parts.push(out.files[0])
   logical+=out.logical;count+=out.count;unique+=out.unique
   codecs.push(...out.codecs)
  }
  files.push(new File(parts,name))
 }
 requireValid(offset===blob.size)
 return {files,logical,count,unique,codecs}
}
