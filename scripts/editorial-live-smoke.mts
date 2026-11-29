import {mkdir,writeFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial,editorialGeminiModel,EDITORIAL_OUTPUT_TOKENS} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
const dir='tmp/editorial-live-proof';
await mkdir(dir,{recursive:true});
const script='Uma geleira desce lentamente pelo vale.';
const direction={style:'auto',brief:'Documentário de natureza, reconstrução de geleira entre montanhas, cores frias, planos de profundidade, movimento de gelo e sem apresentador.'};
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
 // Isolation experiment: same provider and production plan validator, only the
 // synthetic one-scene prompt is shortened. Not the regular product prompt.
 const isolated=[
 'Crie UMA cena documental 2.5D vertical mostrando gelo descendo entre montanhas. Sem apresentador.',
 'Retorne JSON {title,styleResolved:"documentary",styleSummary,scenes:[{text,visual:"custom",composition:"authored",mood:"neutral",palette:"teal",camera:"static",backdrop:{top,bottom,elements:[]},drawing:[]}]}',
 'text literal: '+JSON.stringify(script),
 'Cores #RRGGBB. Fundo: elementos poly com points [[x,y],...] e color em coordenadas 0..1000. Desenho: poly{type:"poly",points,color,depth,strokeWidth:0,anim:"none"}; rect/ellipse com x,y,w,h. Arte x -420..420, y -290..430. depth back/middle/front. Crie montanhas, rocha e geleira reconhecíveis em camadas, em tamanho grande. Não use modelos prontos.',
 'Mova a geleira com motion:[{time:0,dx:0,dy:0},{time:2,dx:40,dy:30,ease:"linear"}] e anim:"none". Mantenha a rocha fixa. Somente JSON válido.'
 ].join('\n');
 promptCharacters=isolated.length;
 return askGeminiForEditorial(isolated);
});
const result=await response.json();
await report({status:response.ok?'accepted':'rejected',calls,metadataStatus,promptCharacters,experiment:'isolated_one_scene',durationMs:Date.now()-started,httpStatus:response.status,code:result.code??null,model,thinkingLevel:'high',styleResolved:result.plan?.styleResolved??null,styleSummary:result.plan?.styleSummary??null,usage:result.usage??null,outputBudget:EDITORIAL_OUTPUT_TOKENS});
if(!response.ok||calls!==1||result.source!=='gemini')throw Error('Gemini did not produce an accepted plan; no fallback.');
const plan=batchPlan(acceptEditorialBlock(batch,result.plan));
if(plan.scenes.length!==1)throw Error('Expected one actual authored scene.');
if(plan.styleResolved!=='documentary')throw Error('Automatic documentary direction was not recognized.');
await writeFile(dir+'/plan.json',JSON.stringify({script,plan},null,2));
