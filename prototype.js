// Blood owns byte comparison and the codec. The host owns the block index and I/O.
const BLOCK=262144, LIMIT=32*1024*1024
const requireValid=ok=>{if(!ok) throw Error('Invalid, damaged or oversized TasiaFS volume.')}
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
async function engine(){
 const {instance:{exports:e}}=await WebAssembly.instantiate(Uint8Array.from(atob('AGFzbQEAAAABJAdgAABgAX8Bf2ABfwBgAn9/AGACf38Bf2AAAX9gBH9/f38BfwMTEgAAAQIDAwQEAwAFAAMDAwYGBgQFAXABAQEFAwEAEQYJAX8BQYCAwAALB3UIBm1lbW9yeQIAEV9fd2FzbV9jYWxsX2N0b3JzAAALYmxvb2RfYWxsb2MABwpibG9vZF9mcmVlAAgVX19ibG9vZF9sYXN0X3RyYXBfcHRyAAoJdGZzX2VxdWFsAA8IdGZzX3BhY2sAEAp0ZnNfdW5wYWNrABEKlxcSAgALLAEBfwJAQQAoAtiNQCIAQQNxRQ0AQQBBAjYC2I1AAAtBACAAQQFyNgLYjUALLQEBfwJAIABBgARPDQAgAEEEdg8LIABBGyAAZyIBa3ZBD3EgAUEEdGtBgANqC0QBAn8gAEEEdiIBQQJ0QeCMwABqIgIgAigCAEF+IABBD3F3cSIANgIAAkAgAA0AQQBBACgCxI1AQX4gAXdxNgLEjUALC2kBAX8CQEEAKAKcgEAgAEcNAEEAQQA2ApyAQA8LIAAoAgQhAgJAIAAoAggiAEUNACAAIAI2AgQLAkACQCACRQ0AIAIgADYCCAwBCyABEAIiAkECdEGggMAAaiAANgIAIAANACACEAMPCwu+AQEDfyAAIAFBAnI2AgAgASAAaiICQXxqIAE2AgACQCACQQAoApiAQEcNAEEAIAA2ApyAQCAAQQA2AgQPCyAAIAEQAiIDQQJ0QaCAwABqIgQoAgAiATYCCCAAQQA2AgQgBCAANgIAAkACQCABRQ0AIAEgADYCBAwBC0EAQQAoAsSNQEEBIANBBHYiAHRyNgLEjUAgAEECdEHgjMAAaiIAIAAoAgBBASADQQ9xdHI2AgALIAIgAigCAEF9cTYCAAuiBwQEfwV+BX8CfkEAIQICQCABQYCAgIAESw0AIAFpQQFHDQAgAEEBIABBAUsbIQMCQAJAIABB6ANLDQAgAUEQSw0AIANBF2oiAUHwB3EhAwJAIAFBBHYiBEECdEGggMAAaiICKAIAIgFFDQAgAiABKAIIIgA2AgACQAJAIABFDQAgAEEANgIEDAELIAQQAwsgAUEIaiECIAFBzILJkQQ2AgQgASADQQNyNgIAIAEgA2oiASABKAIAQQJyNgIADAMLIARBAWohBUIPIQYMAQsgAyABQRAgAUEQSxsiAGoiASADSQ0BIAFBAEgNASAArUJ/fCEGIANBF2pBcHEiAxACIQULIAZCCHwhByAGQn+FIQggA0F4aq0hCUHgjcAAQRBB4I3AAEEQSxutQhd8QvD///8fg0J4fCIKpyELQQAoAsSNQCEMQQAhDUEIIQQCQANAIAUhAEEAIQ4DQAJAAkAgAEGPA0sNAAJAIABBBHYiAkECdEHgjMAAaigCAEF/IABBD3F0cSIBRQ0AIAFoIABB8ANxciEPDAILQX4gAnQgDHEiAUUNACABaCIBQQJ0QeCMwABqKAIAaCABQQR0ciEPDAELQQAhAiANQQFxDQQCQEEAKAKYgEAiAA0AIApC6P///w9WDQULAkAgB0EAKAKcgEAiASAAIAsgABsiBCABGyIBrXwgCIMiECAJfCIGIAStIhFYDQACQCAGQvD///8PVg0AAkAgBqdBf2pBEHYiBD8AIg9PDQAgBiERDAILIAYhESAEIA9rQQFqQABBf0cNAUEAKALEjUAhDAtBASENQX8hBCAOQQFxRQ0FDAMLAkAgAA0AQQAgCzYClIBAC0EAIBGnIgI2ApiAQEEAQQA2ApyAQAwDCyAPQQJ0QaCAwABqIQFBACEAAkACQANAIAEoAgAhASAAIARPDQEgAUUNAQJAIAEoAgBBcHEiAiADSQ0AIAcgAa0iBnwgCIMiECAJfCACrSAGfFgNAwsgAEEBaiEAIAFBCGohAQwACwsgD0EBaiEAIA4gAUEAR3IhDgwBCwsLIAEgAhAEIAIgAWohAgsgEKciBEF4aiIAQcyCyZEENgIEIABBA0EBIAAgAUYiDxsgA3I2AgAgACADaiEDAkAgDw0AIAEgACABaxAFCwJAIAIgA0YNACADIAIgA2sQBSAEDwsCQEEAKAKYgEAgAkcNAEEAQQA2ApyAQCAEDwsgAiACKAIAQQJyNgIAIAQPCyACCx8AEAEgACABEAYhAUEAQQAoAtiNQEF+cTYC2I1AIAEL6QEBBH8QAQJAAkAgAEUNACAAQRBJDQEgAEEPcQ0BQQAoApiAQCICIABNDQEgAEF4aiIDQQAoApSAQEkNASADKAIEQcyCyZEERw0BIAMoAgAiBEENcUEBRw0BIARBEEkNASAEQXBxIgUgAiADa0sNASADQgA3AgACQCAEQQJxDQAgAyAAQXRqKAIAIgBrIgMgABAEIAAgBWohBQsCQCAFIANqIgBBACgCmIBATw0AIAAoAgAiBEEBcQ0AIAAgBEFwcSIEEAQgBCAFaiEFCyADIAUQBQtBAEEAKALYjUBBfnE2AtiNQA8LEAkACwUAEAsACwcAQciNwAALuwEBBX9BACEAQQAoAoyAQEGMgMAAaiIBLQAAIQJBACgCkIBAIQMCQAJAIAJBAUcNACABKAAAQYGEyQFGDQELA0AgASAAaiECIABBAWoiBCEAIAItAAANAAtBAEETNgLIjUBBACADNgLMjUBBACABNgLQjUBBACAEQX9qNgLUjUBBAEECNgLYjUAAC0EAQRM2AsiNQEEAIAM2AsyNQEEAIAEoAAQ2AtCNQEEAQQA2AtSNQEEAQQI2AtiNQAALMABBAEEBNgLIjUBBACABNgLMjUBBACAANgLQjUBBAEEANgLUjUBBAEECNgLYjUAACzAAQQBBBDYCyI1AQQAgATYCzI1AQQAgADYC0I1AQQBBADYC1I1AQQBBAjYC2I1AAAswAEEAQQk2AsiNQEEAIAE2AsyNQEEAIAA2AtCNQEEAQQA2AtSNQEEAQQI2AtiNQAALyQECAX4BfwJAAkACQAJAIAFBAEgNACAArSABrSIEfEKAgICAEFoNAAJAIAANACABDQILIANBAEgNAiACrSADrXxCgICAgBBaDQICQCACDQAgAw0EC0EAIQUCQCABIANHDQADQCAEUCIFDQEgBEJ/fCEEIAItAAAhASAALQAAIQMgAEEBaiEAIAJBAWohAiADIAFGDQALCyAFDwtB2NjjswdBfxAOAAtB2NjjswdBfxAOAAtB2NjjswdBfxAOAAtB2NjjswdBfxAOAAvwAgUCfgF/A34CfwJ+AkACQAJAAkACQCABQQBIDQAgAK0gAa0iBHxCgICAgBBaDQACQCAADQAgAQ0CCyADQQBIDQIgAq0gA60iBXxCgICAgBBaDQICQCACDQAgAw0ECwJAIAFFDQAgA0UNACAAIAFqIAJNDQAgAiADaiAASw0FCyAAQQFqIQZCACEHQgAhCAJAAkADQCAIIARaDQEgBiAIpyIDaiEBQgEhCSAAIANqLQAAIgpB/wFxIQsCQANAIAggCSIMfCINIARaDQEgDEL+AVYNASAMQgF8IQkgAS0AACEDIAFBAWohASADIAtGDQALC0EAIQEgB0ICfCIJIARaDQIgCSAFVg0CIAIgB6dqIgEgDDwAACABQQFqIAo6AAAgCSEHIA0hCAwACwsgB6chAQsgAQ8LQcjA3/4DQX8QDgALQcjA3/4DQX8QDgALQcjA3/4DQX8QDgALQcjA3/4DQX8QDgALQcjA3/4DQX8QDgAL/QIDAn4BfwR+AkACQAJAAkACQAJAAkAgAUEASA0AIACtIAGtIgR8QoCAgIAQWg0AAkAgAA0AIAENAgsgA0EASA0CIAKtIAOtIgV8QoCAgIAQWg0CAkAgAg0AIAMNBAsCQCABRQ0AIANFDQAgACABaiACTQ0AIAIgA2ogAEsNBQtBfyEGAkAgBKdBAXENAEIAIQdCACEIAkADQCAIIARaDQEgACAIp2oxAAAiCVANAiAFIAd9IgogBVYNCCAKIAlUDQIgByAJfCEKIAIgB6dqIQEgACAIQgGEIgenaiEDAkADQCAJUA0BIAcgBFoNCyABIAMtAAA6AAAgCUJ/fCEJIAFBAWohAQwACwsgCEICfCEIIAohBwwACwsgB6dBfyAHIAVRGyEGCyAGDwtB7YPv6AFBfxAOAAtB7YPv6AFBfxAOAAtB7YPv6AFBfxAOAAtB7YPv6AFBfxAOAAtB7YPv6AFBfxAOAAtB7YPv6AFBIxAMAAtB7YPv6AFBORANAAsLHQEAQYCAwAALFDxzdGQucnQ+AAAAAPT///8AAAAA'),c=>c.charCodeAt(0)))
 e.__wasm_call_ctors()
 const a=e.blood_alloc(BLOCK,16), b=e.blood_alloc(BLOCK,16)
 requireValid(a && b)
 return (op,x,y)=>{
  const mem=new Uint8Array(e.memory.buffer)
  mem.set(x,a)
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
async function pack(files,core,z,adaptive=false){
 const table=new Map(),blocks=[],entries=[],payload=[]
 requireValid(files.length && files.length<=128 && files.reduce((s,f)=>s+f.size,0)<=LIMIT)
 for(const file of files){
  const ids=[]
  for await(const data of split(file,adaptive)){
   const key=await digest(data)
   let item=table.get(key)
   if(item && core('equal',item.data,data)){ids.push(item.id);continue}
   table.set(key,{data,id:blocks.length})
   ids.push(blocks.length)
   let encoded=core('pack',data),codec=encoded===data?0:1
   const compressed=z(data)
   if(compressed.length<encoded.length){encoded=compressed;codec=2}
   blocks.push([data.length,encoded.length,codec])
   payload.push(encoded)
  }
  entries.push([file.name,ids])
 }
 const header=directory(blocks,entries)
 requireValid(header.length<=262144)
 const prefix=new Uint8Array([84,70,80,50,0,0,0,0])
 new DataView(prefix.buffer).setUint32(4,header.length,true)
 const body=new Blob([prefix,header,...payload])
 return new Blob([body,await crypto.subtle.digest('SHA-256',await body.arrayBuffer())])
}
async function restore(blob,core,z){
 requireValid(blob.size>=40 && blob.size<=LIMIT+262184)
 const all=new Uint8Array(await blob.arrayBuffer()),body=all.subarray(0,-32)
 requireValid(core('equal',new Uint8Array(await crypto.subtle.digest('SHA-256',body)),all.subarray(-32)))
 const view=new DataView(body.buffer)
 const version=view.getUint32(0)
 requireValid(version===0x54465031||version===0x54465032)
 let offset=8+view.getUint32(4,true)
 requireValid(offset<=262152 && offset<=body.length)
 const [blocks,entries]=version===0x54465032?parseDirectory(body.subarray(8,offset)):JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body.subarray(8,offset)))
 requireValid(Array.isArray(blocks)&&blocks.length<=640&&Array.isArray(entries)&&entries.length>0&&entries.length<=128)
 let size=0,logical=0,count=0
 const chunks=blocks.map(([n,m,c])=>{
  if(version===0x54465031)c=m===n?0:1
  requireValid(c===0?m===n:(c===1||c===2)&&m<n)
  requireValid(Number.isInteger(n)&&Number.isInteger(m)&&m>0&&m<=n&&n<=BLOCK&&(size+=n)<=LIMIT&&offset+m<=body.length)
  const data=body.subarray(offset,offset+m)
  offset+=m
  return c===0?data:c===2?z(data,n):core('unpack',data,n)
 })
 requireValid(offset===body.length)
 const files=entries.map(([name,ids])=>{
  requireValid(typeof name==='string'&&name.length>0&&name.length<=512&&Array.isArray(ids)&&(count+=ids.length)<=640)
  return new File(ids.map(id=>{
   requireValid(Number.isInteger(id)&&id>=0&&id<chunks.length&&(logical+=chunks[id].length)<=LIMIT)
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
 const buttons=document.querySelectorAll('#demo button,#demo input')
 buttons.forEach(b=>b.disabled=true)
 links.forEach(url=>URL.revokeObjectURL(url));links=[]
 ui('downloads').replaceChildren()
 ui('result').textContent='Checking blocks…'
 try{
  const core=await engine(),z=await zstd()
  const archive=opening?files[0]:await pack(files,core,z,ui("adaptive").checked)
  const out=await restore(archive,core,z)
  if(!opening){
   requireValid(files.length===out.files.length)
   for(let i=0;i<files.length;i++){
    requireValid(files[i].name===out.files[i].name && await digest(await files[i].arrayBuffer())===await digest(await out.files[i].arrayBuffer()))
   }
   download(archive,'TasiaFS.tfs')
  }
  ui('result').textContent=(opening?'Checksum verified':'Round trip verified')+' · '+out.logical.toLocaleString('en-US')+' bytes → '+archive.size.toLocaleString('en-US')+' bytes on disk · '+out.unique+' unique blocks out of '+out.count
  const diff=out.logical-archive.size
  ui('result').textContent+=' · '+(diff>0?'Saved ':diff<0?'Grew by ':'No change · ')+Math.abs(diff).toLocaleString('en-US')+' bytes'+(out.logical?' ('+(100*Math.abs(diff)/out.logical).toFixed(3)+'%)':'')+' · '+['Raw','RLE','Zstd'].map((name,i)=>name+' '+out.codecs.filter(x=>x===i).length).join(' / ')
  out.files.forEach(f=>download(f,f.name))
 }catch(err){ui('result').textContent='Could not process files. '+err.message}
 finally{buttons.forEach(b=>b.disabled=false)}
}
ui('sample').onclick=()=>{
 const common=new Uint8Array(BLOCK).fill(65)
 run([new File([common,common],'original.bin'),new File([common,new Uint8Array(BLOCK).fill(66)],'edited.bin')])
}
for(const id of ['choose','openVolume'])ui(id).onchange=e=>{
 const files=Array.from(e.target.files)
 e.target.value=''
 if(files.length)run(files,id==='openVolume')
}
