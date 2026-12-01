import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial,editorialGeminiModel,EDITORIAL_OUTPUT_TOKENS} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
const dir='tmp/editorial-live-proof';
await mkdir(dir,{recursive:true});
const script="Imagine entrar em um quarto abafado, ligar o ar-condicionado e sentir o ambiente mudar. O aparelho puxa o ar quente do quarto e faz esse ar passar por uma serpentina fria. O fluido refrigerante absorve parte desse calor e circula por tubos até a unidade externa. O compressor ajuda a transportar o calor, que é liberado do lado de fora. Dentro do quarto, o ventilador devolve o ar resfriado e o ciclo continua. Por isso, o aparelho não cria frio do nada. Ele retira calor de um lugar e leva para outro.";
const direction={style:'auto',brief:'Vídeo explicativo 2.5D para redes sociais, composição imersiva, narrativa visual clara, ambientes e pessoas quando pertinentes. Escolha a linguagem visual pelo roteiro.'};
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
const initial=startEditorialBatch(script,'2.5d','9:16',direction);
const prior=JSON.parse(await readFile('tmp/editorial-resume-input/checkpoint.json','utf8'));
const previousReport=JSON.parse(await readFile('tmp/editorial-resume-input/provider.json','utf8'));
if(previousReport.status!=='accepted'||previousReport.calls!==1||previousReport.model!==model||previousReport.thinkingLevel!=='high'||prior.script!==initial.script||JSON.stringify(prior.parts)!==JSON.stringify(initial.parts)||prior.engine!==initial.engine||prior.aspect!==initial.aspect||JSON.stringify(prior.direction)!==JSON.stringify(initial.direction)||prior.sceneMode!=='single'||prior.plans?.length!==4)throw Error('Unexpected resume checkpoint.');
const batch=prior.plans.reduce((acc:typeof initial,plan:typeof initial.plans[number])=>acceptEditorialBlock(acc,plan),initial);
const index=batch.plans.length;
if(batch.parts.length<5||batch.sceneMode!=='single')throw Error('Expected resumable single-scene production batch.');
await writeFile(dir+'/checkpoint.json',JSON.stringify(batch,null,2));
const started=Date.now();
const response=await directEditorialPlan({mode:'creative',direction,continuity:batchContinuity(batch)},batch.parts[index],'9:16',true,async prompt=>{
 if(++calls!==1)throw Error('Second provider call blocked.');
 promptCharacters=prompt.length;
 return askGeminiForEditorial(prompt,240000);
});
const result=await response.json();
await report({status:response.ok?'accepted':'rejected',calls,metadataStatus,promptCharacters,durationMs:Date.now()-started,httpStatus:response.status,code:result.code??null,model,thinkingLevel:'high',styleResolved:result.plan?.styleResolved??null,styleSummary:result.plan?.styleSummary??null,usage:result.usage??null});
if(!response.ok||calls!==1||result.source!=='gemini')throw Error('Gemini did not produce an accepted plan; no fallback.');
const accepted=acceptEditorialBlock(batch,result.plan);
const plan=batchPlan(accepted);
if(plan.scenes.length!==5||plan.scenes[4].actionDuration!==4||plan.scenes[4].stage!=='immersive')throw Error('Expected one immersive scene with normalized action clock.');
if(!plan.styleResolved)throw Error('Automatic artistic direction was not resolved.');
await writeFile(dir+'/checkpoint.json',JSON.stringify(accepted,null,2));
await writeFile(dir+'/plan.json',JSON.stringify({script:accepted.parts.slice(0,accepted.plans.length).join(' '),plan,source:'gemini',block:accepted.plans.length,total:batch.parts.length},null,2));
