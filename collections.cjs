// node collections.cjs path/to/collection ...
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
let source=''
for(const script of ['zstd','model','large','predictor','universal','collection','learned','extended','prototype']){
 let code=fs.readFileSync(script+'.js','utf8')
 if(script==='prototype')code=code.split('const ui=')[0]+'const ui=id=>({checked:["gguf","maximum","shared"].includes(id)})'
 source+=code+'\n'
}
const ctx=vm.runInThisContext('(()=>{'+source+';return {engine,zstd,pack,restore,bwt,unbwt,decimalRuns,contextCodec,decodeUniversal,decorate}})()')

async function benchmark(){
 const core=await ctx.engine(),z=await ctx.zstd()
 for(const dir of process.argv.slice(2)){
  const names=fs.readdirSync(dir).sort()
  const files=names.map(name=>new File([fs.readFileSync(path.join(dir,name))],name))
  const {archive,normalSize,solidSize}=await ctx.pack(files,core,z,false,false)
  const restored=await ctx.restore(archive,core,z)
  assert.equal(restored.files.length,files.length)
  for(const [i,f] of restored.files.entries()){
   assert.equal(f.name,names[i])
   assert.deepEqual(Buffer.from(await f.arrayBuffer()),fs.readFileSync(path.join(dir,names[i])))
  }
  console.log(path.basename(dir),files.length,restored.logical,normalSize,solidSize,archive.size,restored.solid||'separate')
 }
}
benchmark().catch(e=>{console.error(e);process.exitCode=1})
