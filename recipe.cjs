const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
let source=''
for(const script of ['recipe','zstd','neural','float','quant','mp4','model','large','predictor','universal','collection','learned','extended','prototype']){
 let code=fs.readFileSync(script+'.js','utf8')
 if(script==='prototype')code=code.split('const ui=')[0]+'const ui=id=>({checked:["gguf","maximum","shared"].includes(id)})'
 source+=code+'\n'
}
const ctx=vm.runInThisContext('(()=>{'+source+';return {recipeRestore,recipePack,recipeListing,engine,quantPack,floatPack,aiPack,mpEncode,mpDecode,zstd,pack,restore,bwt,unbwt,decimalRuns,contextCodec,decodeUniversal,decorate}})()')
// Only the bundled project sources above are loaded as JS. Archives are bytecode data.
async function main(){
 const [action,file,out]=process.argv.slice(2)
 assert(['pack','control','restore','verify'].includes(action)&&file,'node recipe.cjs pack|control|restore|verify input [output]')
 const src=fs.readFileSync(file)
 if(action==='restore'||action==='verify'){
  const [f]=(await ctx.recipeRestore(new Blob([src]))).files
  const decoded=Buffer.from(await f.arrayBuffer())
  if(action==='restore')fs.writeFileSync(out,decoded,{flag:'wx'})
  else {assert.equal(f.name,path.basename(out));assert(decoded.equals(fs.readFileSync(out)))}
  console.log('Verified',f.name,decoded.length)
  return
 }
 const name=path.basename(file),trace={}
 const archive=await ctx.recipePack(new File([src],name),action==='control',trace)
 const [f]=(await ctx.recipeRestore(archive)).files
 assert.equal(f.name,name)
 assert(Buffer.from(await f.arrayBuffer()).equals(src))
 console.log(ctx.recipeListing(trace,true))
 console.log('Verified',src.length,'->',archive.size)
 if(out)fs.writeFileSync(out,Buffer.from(await archive.arrayBuffer()),{flag:'wx'})
}
main().catch(e=>{console.error(e);process.exitCode=1})
