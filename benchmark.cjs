// node benchmark.cjs path/to/fixtures/*
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
let source=''
for(const script of ['zstd','model','large','predictor','universal','collection','learned','extended','prototype']){
 let code=fs.readFileSync(script+'.js','utf8')
 if(script==='prototype')code=code.split('const ui=')[0]+'const ui=id=>({checked:["gguf","maximum"].includes(id)})'
 source+=code+'\n'
}
const ctx=vm.runInThisContext('(()=>{'+source+';return {engine,zstd,pack,restore,bwt,unbwt,decimalRuns,contextCodec,decodeUniversal,decorate}})()')
async function bench(){
 const core=await ctx.engine(),z=await ctx.zstd()
 for(const n of [1,2,7,256,1021,4096]){
  for(const src of [new Uint8Array(n).fill(48),Uint8Array.from({length:n},(_,i)=>i%13),crypto.getRandomValues(new Uint8Array(n))]){
   const {out,row}=ctx.bwt(src)
   assert.equal(Buffer.compare(src,ctx.unbwt(out,row)),0)
   const digits=ctx.decimalRuns(src)
   if(digits)assert.equal(Buffer.compare(src,ctx.decimalRuns(digits,true)),0)
  }
 }
 const sample=Uint8Array.from({length:8192},(_,i)=>i%11)
 const {out:ranks,row}=ctx.bwt(sample)
 for(const codec of [8,9]){
  const enc=codec===8?z(ranks):ctx.contextCodec(ranks)
  assert.ok(enc.length<sample.length)
  assert.equal(Buffer.compare(sample,ctx.decodeUniversal(codec,ctx.decorate(enc,row),sample.length,core,z)),0)
 }
 for(const file of process.argv.slice(2)){
  const input=fs.readFileSync(file),name=path.basename(file)
  const {archive}=await ctx.pack([new File([input],name)],core,z,false,false)
  const out=await ctx.restore(archive,core,z)
  assert.equal(out.files[0].name,name)
  assert.deepEqual(Buffer.from(await out.files[0].arrayBuffer()),input)
  console.log(name,input.length,archive.size,out.codecs.join(','))
 }
}
bench().catch(err=>{console.error(err);process.exitCode=1})
