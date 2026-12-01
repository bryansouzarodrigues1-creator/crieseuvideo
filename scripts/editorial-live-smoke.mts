import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial,editorialGeminiModel,EDITORIAL_OUTPUT_TOKENS} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
const dir='tmp/editorial-live-proof';
await mkdir(dir,{recursive:true});
const script="Imagine entrar em um quarto abafado, ligar o ar-condicionado e sentir o ambiente mudar. O aparelho puxa o ar quente do quarto e faz esse ar passar por uma serpentina fria. O fluido refrigerante absorve parte desse calor e circula por tubos até a unidade externa. O compressor ajuda a transportar o calor, que é liberado do lado de fora. Dentro do quarto, o ventilador devolve o ar resfriado e o ciclo continua. Por isso, o aparelho não cria frio do nada. Ele retira calor de um lugar e leva para outro.";
const direction={style:'auto',brief:'Vídeo explicativo 2.5D para redes sociais, composição imersiva, narrativa visual clara, ambientes e pessoas quando pertinentes. Escolha a linguagem visual pelo roteiro.'};
let calls=0;
const maxCalls=2;
const key=process.env.GEMINI_API_KEY;
const model=editorialGeminiModel();
const report=async(data:unknown)=>writeFile(dir+'/provider.json',JSON.stringify(data,null,2));
if(process.env.EDITORIAL_LIVE_APPROVAL!=='UP_TO_TWO_FREE_TIER_GEMINI_CALLS'||!key){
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
if(previousReport.status!=='accepted'||previousReport.calls!==1||previousReport.model!==model||previousReport.thinkingLevel!=='high'||prior.script!==initial.script||JSON.stringify(prior.parts)!==JSON.stringify(initial.parts)||prior.engine!==initial.engine||prior.aspect!==initial.aspect||JSON.stringify(prior.direction)!==JSON.stringify(initial.direction)||prior.sceneMode!=='single'||prior.plans?.length!==5)throw Error('Unexpected resume checkpoint.');
let batch=prior.plans.reduce((acc:typeof initial,plan:typeof initial.plans[number])=>acceptEditorialBlock(acc,plan),initial);
if(batch.sceneMode!=='single'||batch.parts.length-batch.plans.length!==maxCalls)throw Error('Expected exactly two remaining scenes.');
const attempts:unknown[]=[];
async function persist(){
 const plan=batchPlan(batch);
 await writeFile(dir+'/checkpoint.json',JSON.stringify(batch,null,2));
 await writeFile(dir+'/plan.json',JSON.stringify({script:batch.parts.slice(0,batch.plans.length).join(' '),plan,source:'gemini',block:batch.plans.length,total:batch.parts.length},null,2));
 await writeFile(dir+'/attempts.json',JSON.stringify({calls,maxCalls,completed:batch.plans.length,total:batch.parts.length,attempts},null,2));
}
await persist();
while(batch.plans.length<batch.parts.length){
 const index=batch.plans.length;
 let blockCalls=0,promptCharacters=0;
 const started=Date.now();
 const response=await directEditorialPlan({mode:'creative',direction,continuity:batchContinuity(batch)},batch.parts[index],'9:16',true,async prompt=>{
  if(blockCalls!==0||calls>=maxCalls)throw Error('Generation budget exhausted.');
  blockCalls++;calls++;promptCharacters=prompt.length;
  return askGeminiForEditorial(prompt,240000);
 });
 const result=await response.json();
 let next:typeof batch|undefined;
 let validationError:string|null=null;
 if(response.ok&&blockCalls===1&&result.source==='gemini'){
  try{
   const accepted=acceptEditorialBlock(batch,result.plan);
   const scene=accepted.plans.at(-1)?.scenes[0];
   if(!scene||scene.actionDuration!==4||scene.stage!=='immersive'||!batchPlan(accepted).styleResolved)throw Error('Scene contract failed.');
   next=accepted;
  }catch{validationError='invalid_checkpoint_transition';}
 }
 const entry={status:next?'accepted':'rejected',block:index+1,calls:blockCalls,metadataStatus,promptCharacters,durationMs:Date.now()-started,httpStatus:response.status,code:validationError??result.code??null,model,thinkingLevel:'high',styleResolved:result.plan?.styleResolved??null,styleSummary:result.plan?.styleSummary??null,usage:result.usage??null};
 attempts.push(entry);
 await report(entry);
 if(next)batch=next;
 await persist();
 if(!next)throw Error('Block rejected; checkpoint retained, no retry or fallback.');
}
if(calls!==maxCalls||batchPlan(batch).scenes.length!==batch.parts.length)throw Error('Incomplete final video.');
