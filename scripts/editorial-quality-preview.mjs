import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
const out='tmp/editorial-live-proof';
const supplied=JSON.parse(await readFile(out+'/plan.json','utf8'));
if(supplied.source!=='gemini'||supplied.plan.scenes.length!==1)throw Error('Gemini plan required.');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4198/')&&!r.request().url().includes('/api/ai/')?r.continue():r.abort());
 await page.route('http://127.0.0.1:4198/__quality-proof',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Quality proof</title>'}));
 await page.goto('http://127.0.0.1:4198/__quality-proof');
 const result=await page.evaluate(async plan=>{
  const {fitToTrack,totalDuration}=await import('/src/studio/explainer/plan.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  const {qualityGate}=await import('/src/studio/explainer/editorialStoryboard.ts');
  await document.fonts.ready;
  const timed=fitToTrack(plan,6),duration=totalDuration(timed);
  const review=inspectEditorialFrames(timed),gate=qualityGate(review.issues);
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d');
  const frames=[.05,.25,.5,.75,.95].map(f=>{drawExplainerFrame(ctx,timed,duration*f);return {fraction:f,jpeg:canvas.toDataURL('image/jpeg',.9).split(',')[1]};});
  return {review,gate,frames};
 },supplied.plan);
 for(let i=0;i<result.frames.length;i++)await writeFile(out+'/preview-'+(i+1)+'.jpg',Buffer.from(result.frames[i].jpeg,'base64'));
 await writeFile(out+'/quality-gate.json',JSON.stringify({review:result.review,gate:result.gate,previewTiming:'6-second provisional track, not real narration'},null,2));
 if(!result.gate.passed)throw Error('Visual heuristic gate rejected candidate; previews preserved, no export.');
}finally{await browser.close();}
