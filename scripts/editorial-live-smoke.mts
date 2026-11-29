import {mkdir,writeFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
const dir='tmp/editorial-live-proof';
await mkdir(dir,{recursive:true});
const script='Uma geleira se move lentamente pela montanha. Ao longo do tempo, o gelo esculpe o vale.';
const direction={style:'auto',brief:'Documentário de natureza: geleira entre montanhas, visão ampla cinematográfica, profundidade em camadas e detalhe do gelo esculpindo a rocha. Cores frias, movimento calmo e sem apresentador.'};
let calls=0,promptCharacters=0;
if(process.env.EDITORIAL_LIVE_APPROVAL!=='ONE_FREE_TIER_GEMINI_CALL'||!process.env.GEMINI_API_KEY){
 await writeFile(dir+'/provider.json',JSON.stringify({status:'blocked',calls:0,reason:'Explicit free-tier approval and GitHub secret required.'}));
 throw Error('Live proof blocked: approval or key missing.');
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
await writeFile(dir+'/provider.json',JSON.stringify({status:response.ok?'accepted':'rejected',calls,promptCharacters,durationMs:Date.now()-started,httpStatus:response.status,code:result.code??null,model:result.model??null,thinkingLevel:result.thinkingLevel??null,styleResolved:result.plan?.styleResolved??null,styleSummary:result.plan?.styleSummary??null},null,2));
if(!response.ok||calls!==1||result.source!=='gemini')throw Error('Gemini did not produce an accepted plan; no fallback.');
const accepted=acceptEditorialBlock(batch,result.plan);
const plan=batchPlan(accepted);
if(plan.styleResolved!=='documentary')throw Error('Automatic documentary direction was not recognized.');
await writeFile(dir+'/plan.json',JSON.stringify({script,plan},null,2));
