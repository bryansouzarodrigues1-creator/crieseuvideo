import {mkdir,writeFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial,editorialGeminiModel,EDITORIAL_OUTPUT_TOKENS} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
const dir='tmp/editorial-live-proof';
await mkdir(dir,{recursive:true});
const script='Uma geleira se move lentamente pela montanha. Ao longo do tempo, o gelo esculpe o vale.';
const direction={style:'auto',brief:'Documentário de natureza, reconstrução de geleira entre montanhas, cores frias, planos de profundidade, movimento de gelo e sem apresentador. Use palco imersivo em tela inteira, dois momentos visuais distintos: avanço do gelo e efeito no vale.'};
let calls=0,promptCharacters=0;
const key=process.env.GEMINI_API_KEY;
const model=editorialGeminiModel();
const report=async(data:unknown)=>writeFile(dir+'/provider.json',JSON.stringify(data,null,2));
if(process.env.EDITORIAL_LIVE_APPROVAL!=='ONE_FREE_TIER_GEMINI_CALL'||!key){
 await report({status:'blocked',calls:0,reason:'Explicit free-tier approval and GitHub secret required.'});
 throw Error('Live proof blocked: approval or key missing.');
}
// Read-only model metadata, never output the credential or provider body.
let metadataStatus=0;
try{
 const meta=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model),{headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(15000),redirect:'error'});
 metadataStatus=meta.status;
 if(!meta.ok)throw Error('Model metadata unavailable.');
 const json=await meta.json();
 if(typeof json.outputTokenLimit==='number'&&json.outputTokenLimit<EDITORIAL_OUTPUT_TOKENS)throw Error('Configured output budget exceeds model metadata.');
 if(!Array.isArray(json.supportedGenerationMethods)||!json.supportedGenerationMethods.includes('generateContent'))throw Error('Model does not advertise generateContent.');
}catch{
 await report({status:'blocked',calls:0,model,metadataStatus,code:'model_metadata_unavailable'});
 throw Error('Model metadata preflight failed; no inference made.');
}
const batch=startEditorialBatch(script,'2.5d','9:16',direction);
if(batch.parts.length!==1)throw Error('Expected one short documentary block.');
const started=Date.now();
const response=await directEditorialPlan({mode:'creative',direction,continuity:batchContinuity(batch)},batch.parts[0],'9:16',true,async prompt=>{
 if(++calls!==1)throw Error('Second provider call blocked.');
 promptCharacters=prompt.length;
 return askGeminiForEditorial(prompt);
});
const result=await response.json();
await report({status:response.ok?'accepted':'rejected',calls,metadataStatus,promptCharacters,durationMs:Date.now()-started,httpStatus:response.status,code:result.code??null,model,thinkingLevel:'high',styleResolved:result.plan?.styleResolved??null,styleSummary:result.plan?.styleSummary??null,usage:result.usage??null});
if(!response.ok||calls!==1||result.source!=='gemini')throw Error('Gemini did not produce an accepted plan; no fallback.');
const plan=batchPlan(acceptEditorialBlock(batch,result.plan));
if(plan.styleResolved!=='documentary')throw Error('Automatic documentary direction was not recognized.');
await writeFile(dir+'/plan.json',JSON.stringify({script,plan},null,2));
if(plan.scenes.length<2||!plan.scenes.every(s=>s.stage==='immersive'))throw Error('Expected at least two actual immersive documentary scenes.');
