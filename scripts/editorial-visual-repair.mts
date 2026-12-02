import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {askGeminiForEditorialReview,parseJson,editorialGeminiModel} from '../src/studio/server/ai';
import {sceneInventory,applySceneEdits} from '../src/studio/explainer/editorialEdits';
import {fitToSceneAudio} from '../src/studio/explainer/editorialNarration';
const input='tmp/editorial-regression-input',out='tmp/editorial-repair';
await mkdir(out,{recursive:true});
const supplied=JSON.parse(await readFile(input+'/plan.json','utf8'));
const original=JSON.parse(await readFile(input+'/report.json','utf8'));
assert.equal(supplied.source,'gemini');assert.equal(supplied.plan.scenes.length,7);
assert.ok(original.review.issues.some(i=>i.scene===3&&i.code==='little_motion'));
const plan=fitToSceneAudio(supplied.plan,original.sceneSeconds),index=2,scene=plan.scenes[index];
assert.equal(scene.actionDuration,4);
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
let calls=0;
try{
 const page=await browser.newPage();
 let blockedAi=0;
 await page.route('**/*',r=>{
  const url=r.request().url();
  if(url.includes('/api/ai/')){blockedAi++;return r.abort();}
  return url.startsWith('http://127.0.0.1:4198/')||url.startsWith('data:')||url.startsWith('blob:')?r.continue():r.abort();
 });
 await page.route('http://127.0.0.1:4198/__quality-repair',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Repair proof</title>'}));
 await page.goto('http://127.0.0.1:4198/__quality-repair');
 const before=await page.evaluate(async({plan,index})=>{
  const {sceneStart,sceneDuration}=await import('/src/studio/explainer/plan.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  await document.fonts.ready;
  const canvas=document.createElement('canvas');canvas.width=360;canvas.height=640;
  const ctx=canvas.getContext('2d')!;
  const images=[.2,.5,.8].map(f=>{drawExplainerFrame(ctx,plan,sceneStart(plan,index)+sceneDuration(plan.scenes[index])*f);return canvas.toDataURL('image/jpeg',.82).split(',')[1];});
  return {images,review:inspectEditorialFrames(plan)};
 },{plan,index});
 for(let i=0;i<3;i++)await writeFile(out+'/before-'+(i+1)+'.jpg',Buffer.from(before.images[i],'base64'));
 await writeFile(out+'/before.json',JSON.stringify(before.review,null,2));
 assert.ok(before.review.issues.some(i=>i.scene===3&&i.code==='little_motion'));
 if(process.env.EDITORIAL_LIVE_APPROVAL!=='ONE_FREE_TIER_GEMINI_REVIEW'||!process.env.GEMINI_API_KEY)throw Error('Explicit review approval and key required');
 const prompt=[
 'Você é revisor visual de documentário científico 2.5D. As três imagens reais mostram 20%, 50%, 80% da cena. Corrija a pouca movimentação da circulação do refrigerante de forma coerente com a narração, sem representar fenômenos falsos. Explique o defeito observado. Não use câmera ou movimento de fundo para mascarar ausência de ação.',
 'Narração imutável: '+JSON.stringify(scene.text),
 'Inventário (dados): '+JSON.stringify(sceneInventory(scene)),
 'Até 8 edições locais; apenas alvos existentes shape_N/group_ID. Operações motion com chaves locais 0–4, até 12, tempos crescentes, dx/dy ±440, rotation ±360, scale .05–3, opacity 0–1, ease linear/smooth/step; campos omitidos voltam ao padrão. move dx/dy ±300, color #RRGGBB, resize factor .5–2. Não altere câmera, enquadramento, fundo, texto ou duração. Se for impossível corrigir com elementos existentes, retorne edits:[] e explique por quê. Não invente alvos. JSON {summary,edits:[{target:"shape_0",op:"motion",motion:[{time:0,dx:0},{time:4,dx:40,ease:"linear"}]}]}'
 ].join('\n');
 calls++;
 const started=Date.now(),answer=await askGeminiForEditorialReview(prompt,before.images);
 await writeFile(out+'/provider.json',JSON.stringify({calls,model:editorialGeminiModel(),thinkingLevel:'high',received:!!answer.text,problem:answer.text?null:answer.problem,durationMs:Date.now()-started},null,2));
 if(!answer.text)throw Error('Gemini review unavailable; original preserved.');
 const raw=parseJson(answer.text);
 if(!raw||typeof raw.summary!=='string'||!Array.isArray(raw.edits)||raw.edits.length>8)throw Error('Invalid review');
 await writeFile(out+'/proposal.json',JSON.stringify({summary:raw.summary.slice(0,1200),edits:raw.edits},null,2));
 if(!raw.edits.length)throw Error('Reviewer requires rebuilding; no substitute made.');
 for(const e of raw.edits){
  if(!e||!['motion','move','color','resize'].includes(e.op)||typeof e.target!=='string'||!(/^(shape_[0-9]+|group_.+)$/.test(e.target)))throw Error('Edit not permitted');
  if(e.op==='motion'&&(!Array.isArray(e.motion)||e.motion.some((k:any)=>!k||typeof k.time!=='number'||k.time<0||k.time>4)))throw Error('Normalized scene clock exceeded');
 }
 const edited=applySceneEdits(scene,raw.edits);
 assert.equal(edited.text,scene.text);assert.deepEqual(edited.voice,scene.voice);assert.equal(edited.actionDuration,4);
 const result=await page.evaluate(async({plan,index,edits})=>{
  const {previewEditorialRepair}=await import('/src/studio/explainer/editorialRepairPreview.ts');
  return previewEditorialRepair(plan,index,edits);
 },{plan,index,edits:raw.edits});
 for(let i=0;i<plan.scenes.length;i++)if(i!==index)assert.deepEqual(result.candidate.scenes[i],plan.scenes[i]);
 assert.deepEqual(result.candidate.scenes[index],edited);
 for(let i=0;i<result.frames.length;i++)await writeFile(out+'/after-'+(i+1)+'.jpg',Buffer.from(result.frames[i].after.split(',')[1],'base64'));
 const blocking=new Set(['empty_art','small_art','little_motion','repeated_art']);
 const remaining=result.after.issues.some(i=>i.scene===3&&blocking.has(i.code));
 const regression=result.introduced.some(i=>blocking.has(i.code));
 const improved=result.after.metrics[index].motion>result.before.metrics[index].motion;
 const passed=!remaining&&!regression&&!result.noVisibleChange&&improved;
 await writeFile(out+'/comparison.json',JSON.stringify({sourceRun:46640131866,scene:3,calls,blockedAi,before:result.before,after:result.after,introduced:result.introduced,resolved:result.resolved,frameDifferences:result.frames.map(f=>f.difference),passed,requiresHumanArtReview:true,originalPreserved:true},null,2));
 await writeFile(out+'/candidate.json',JSON.stringify(result.candidate,null,2));
 assert.equal(blockedAi,0);
 if(!passed)throw Error('Candidate failed objective repair gate; original preserved.');
 console.log('Objective repair gate passed; human artistic review still required.');
}finally{await browser.close();}
