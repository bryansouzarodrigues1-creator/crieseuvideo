import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const input='tmp/editorial-regression-input',out='tmp/editorial-regression';
await mkdir(out,{recursive:true});
const supplied=JSON.parse(await readFile(input+'/plan.json','utf8'));
const report=JSON.parse(await readFile(input+'/report.json','utf8'));
assert.equal(supplied.source,'gemini');
assert.equal(supplied.plan.scenes.length,7);
assert.equal(report.sceneSeconds.length,7);
assert.ok(report.review.issues.some(i=>i.scene===3&&i.code==='little_motion'));
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();
 let blockedAi=0;
 await page.route('**/*',r=>{
  const url=r.request().url();
  if(url.includes('/api/ai/')){blockedAi++;return r.abort();}
  return url.startsWith('http://127.0.0.1:4198/')||url.startsWith('data:')||url.startsWith('blob:')?r.continue():r.abort();
 });
 await page.route('http://127.0.0.1:4198/__quality-regression',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Offline regression</title>'}));
 await page.goto('http://127.0.0.1:4198/__quality-regression');
 const result=await page.evaluate(async({plan,durations})=>{
  const {fitToSceneAudio}=await import('/src/studio/explainer/editorialNarration.ts');
  const {sceneStart,sceneDuration}=await import('/src/studio/explainer/plan.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  const {qualityGate}=await import('/src/studio/explainer/editorialStoryboard.ts');
  await document.fonts.ready;
  const timed=fitToSceneAudio(plan,durations);
  const review=inspectEditorialFrames(timed),gate=qualityGate(review.issues);
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d');
  const frames=timed.scenes.flatMap((scene,i)=>[.05,.25,.5,.75,.95].map(f=>{
    drawExplainerFrame(ctx,timed,sceneStart(timed,i)+sceneDuration(scene)*f);
    return {scene:i+1,f,jpeg:canvas.toDataURL('image/jpeg',.88).split(',')[1]};
  }));
  return {review,gate,frames};
 },{plan:supplied.plan,durations:report.sceneSeconds});
 for(const frame of result.frames)await writeFile(out+'/scene-'+frame.scene+'-'+Math.round(frame.f*100)+'.jpg',Buffer.from(frame.jpeg,'base64'));
 await writeFile(out+'/regression.json',JSON.stringify({sourceRun:46640131866,source:'archived Gemini plan; no new inference',originalReview:report.review,currentReview:result.review,gate:result.gate,blockedAi,frames:result.frames.length},null,2));
 assert.equal(blockedAi,0);
 assert.equal(result.frames.length,35);
 assert.equal(result.gate.passed,false,'Previously weak video must not pass automatic quality gate');
 assert.ok(result.gate.blocking.some(i=>i.scene===3&&i.code==='little_motion'),'Known third-scene regression must be blocked');
 assert.equal(result.gate.requiresHumanArtReview,true);
 console.log('PASS: previously accepted Gemini video rejected by real-render quality gate; no new inference.');
}finally{await browser.close();}
