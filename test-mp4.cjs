// Run with Node 24 and ffmpeg with libx264. Uses generated data only.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const os=require('node:os'),path=require('node:path')
const ctx=vm.createContext({crypto:globalThis.crypto,Blob,File,TextEncoder,TextDecoder,atob,setTimeout,checkpoint(){}})
for(const name of ['zstd','predictor','mp4','prototype']){
 let code=fs.readFileSync(name+'.js','utf8')
 if(name==='prototype')code=code.split('const ui=')[0]+'const ui=()=>({})'
 vm.runInContext(code,ctx)
}
async function test(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tfm5-'))
 try{
  const z=await ctx.zstd(),core=await ctx.engine()
  for(const flag of ['+faststart','-faststart','+frag_keyframe+empty_moov']){
   const file=path.join(dir,'sample.mp4')
   execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=128x72:rate=24','-f','lavfi','-i','sine=frequency=600','-t','2','-c:v','libx264','-c:a','aac','-movflags',flag,file])
   const input=fs.readFileSync(file)
   const archive=await ctx.mpEncode(new File([input],'video.mp4'),z,true)
   if(flag.includes('frag')){assert.equal(archive,null);continue}
   assert.ok(archive)
   const restored=await ctx.mpDecode(archive,core,z)
   assert.deepEqual(Buffer.from(await restored.files[0].arrayBuffer()),input)
   await assert.rejects(ctx.mpDecode(archive.slice(0,-1),core,z))
  }
  console.log('MP4 round trips, truncation and fragmented fallback passed')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e);process.exitCode=1})
