// MIB=2 node ai09.cjs path/to/collection ...  Optional FLOAT=1 or QUANT=1 for one GGUF.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
let source=''
for(const script of ['zstd','neural','float','quant','mp4','model','large','predictor','universal','collection','learned','extended','prototype']){
 let code=fs.readFileSync(script+'.js','utf8')
 if(script==='prototype')code=code.split('const ui=')[0]+'const ui=id=>({checked:["gguf","maximum","shared"].includes(id)})'
 source+=code+'\n'
}
const ctx=vm.runInThisContext('(()=>{'+source+';return {engine,quantPack,floatPack,aiPack,mpEncode,mpDecode,zstd,pack,restore,bwt,unbwt,decimalRuns,contextCodec,decodeUniversal,decorate}})()')

async function benchmark(){
 const core=await ctx.engine(),z=await ctx.zstd()
 for(const dir of process.argv.slice(2)){
  const names=fs.readdirSync(dir).sort()
  const files=names.map(name=>new File([fs.readFileSync(path.join(dir,name))],name))
  const m=Number(process.env.MIB||0),start=Date.now()
  const special=process.env.MP||process.env.QUANT||process.env.FLOAT
  assert([0,2,32].includes(m)&&(!special||(m&&files.length===1)))
  let archive
  if(process.env.MP)archive=await ctx.mpEncode(files[0],z,true,[m])
  else if(process.env.QUANT)archive=await ctx.quantPack(files[0],m)
  else if(process.env.FLOAT)archive=await ctx.floatPack(files[0],m)
  else if(m)archive=await ctx.aiPack(files,m)
  else archive=(await ctx.pack(files,core,z,false,false)).archive
  if(!archive){console.log(path.basename(dir),m,'unsupported layout');continue}
  if(!m&&names[0].endsWith('.mp4')){
   const mp=await ctx.mpEncode(files[0],z,true)
   if(mp&&mp.size<archive.size)archive=mp
  }
  const magic=await archive.slice(0,4).text()
  console.log(path.basename(dir),m,archive.size,magic,Date.now()-start)
  const restored=['TFM5','TFM9'].includes(magic)?await ctx.mpDecode(archive,core,z):await ctx.restore(archive,core,z)
  assert.equal(restored.files.length,files.length)
  for(const [i,f] of restored.files.entries()){
   assert.equal(f.name,names[i])
   assert.deepEqual(Buffer.from(await f.arrayBuffer()),fs.readFileSync(path.join(dir,names[i])))
  }
  console.log(path.basename(dir),m,'verified',Date.now()-start)
 }
}
benchmark().catch(e=>{console.error(e);process.exitCode=1})
