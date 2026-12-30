const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
let source=''
for(const script of ['recipe','zstd','neural','float','quant','mp4','model','large','predictor','universal','collection','learned','extended','prototype']){
 let code=fs.readFileSync(script+'.js','utf8')
 if(script==='prototype')code=code.split('const ui=')[0]+'const ui=id=>({checked:["gguf","maximum","shared"].includes(id)})'
 source+=code+'\n'
}
const ctx=vm.runInThisContext('(()=>{'+source+';return {recipeRestore,recipePack,recipeListing,engine,quantPack,floatPack,aiPack,mpEncode,mpDecode,zstd,pack,restore,bwt,unbwt,decimalRuns,contextCodec,decodeUniversal,decorate}})()')
;(async()=>{
 const data=Uint8Array.from({length:30000},(_,i)=>(i*31+52)&255)
 data[100]^=7;data[27000]^=3
 const t={},b=await ctx.recipePack(new File([data],'rec.bin'),false,t)
 console.log(t.plan)
 assert(t.plan[0][1]===5)
 assert.deepEqual(new Uint8Array(await (await ctx.recipeRestore(b)).files[0].arrayBuffer()),data)
 const body=new Uint8Array(await b.slice(0,-32).arrayBuffer())
 body[body.length-1]^=1
 const bad=new Blob([body,await crypto.subtle.digest('SHA-256',body)])
 await assert.rejects(ctx.recipeRestore(bad))
 console.log('Changed instructions with fresh outer digest rejected')
})()
