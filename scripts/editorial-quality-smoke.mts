import {mkdir,writeFile} from 'node:fs/promises';
import {directEditorialPlan} from '../src/studio/server/editorialDirector';
import {askGeminiForEditorial,editorialGeminiModel,parseJson} from '../src/studio/server/ai';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../src/studio/explainer/editorialBatch';
import {validateStoryboard,storyboardPrompt,compileStoryboardPrompt} from '../src/studio/explainer/editorialStoryboard';
const dir='tmp/editorial-live-proof';await mkdir(dir,{recursive:true});
const script='Imagine entrar em um quarto abafado, ligar o ar-condicionado e sentir o ambiente mudar.';
const direction={style:'science',brief:'Explicação científica 2.5D. Quarto real reconhecível e imersivo; mostre causa e consequência com iluminação, profundidade, detalhes do aparelho e atuação quando pertinente. Não faça publicidade.'};
const records:unknown[]=[];let calls=0;
async function report(){await writeFile(dir+'/provider.json',JSON.stringify({calls,model:editorialGeminiModel(),records},null,2));}
if(process.env.EDITORIAL_LIVE_APPROVAL!=='UP_TO_TWO_FREE_TIER_GEMINI_CALLS'||!process.env.GEMINI_API_KEY||process.env.EDITORIAL_COMPACT_SCENE_PROMPT==='true')throw Error('Test approval/key/advanced direction required.');
async function ask(prompt:string,stage:string){
 if(calls>=2)throw Error('Budget exceeded');calls++;
 const start=Date.now();
 const result=await askGeminiForEditorial(prompt,240000);
 records.push({stage,durationMs:Date.now()-start,model:result.model,thinkingLevel:result.thinkingLevel,received:!!result.text,problem:result.text?null:result.problem,usage:result.usage});
 await report();return result;
}
const first=await ask(storyboardPrompt(script),'storyboard');
if(!first.text)throw Error('Storyboard provider failed; no fallback.');
const board=validateStoryboard(parseJson(first.text),script);
await writeFile(dir+'/storyboard.json',JSON.stringify(board,null,2));
const batch=startEditorialBatch(script,'2.5d','9:16',direction);
if(batch.parts.length!==1)throw Error('Expected exactly one scene.');
const res=await directEditorialPlan({mode:'creative',direction,continuity:batchContinuity(batch)},script,'9:16',true,prompt=>ask(compileStoryboardPrompt(prompt,board),'geometry'));
const data=await res.json();
await writeFile(dir+'/validation.json',JSON.stringify({httpStatus:res.status,code:data.code??null,source:data.source??null},null,2));
if(!res.ok||data.source!=='gemini'||calls!==2)throw Error('Geometry failed; no substitute.');
const accepted=acceptEditorialBlock(batch,data.plan),plan=batchPlan(accepted);
if(plan.scenes.length!==1||plan.scenes[0].stage!=='immersive'||plan.scenes[0].actionDuration!==4||plan.styleResolved!=='science')throw Error('Scene contract failed.');
await writeFile(dir+'/plan.json',JSON.stringify({script,plan,source:'gemini'},null,2));
await writeFile(dir+'/checkpoint.json',JSON.stringify(accepted,null,2));
