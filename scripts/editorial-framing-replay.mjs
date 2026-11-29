// Permanent visual regression: actual accepted Gemini geometry and measured original timing.
// No external API, no original WAV required; renders stills only, not a new narrated proof.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {plan,duration,baseline} from './fixtures/gemini-glacier.mjs';
const out='tmp/editorial-replay';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();const blocked=[];
 await page.route('**/*',route=>{const u=route.request().url();if(u.startsWith('http://127.0.0.1:4198/')&&!u.includes('/api/ai/'))return route.continue();if(u.startsWith('blob:')||u.startsWith('data:'))return route.continue();blocked.push(u);return route.abort();});
 await page.route('http://127.0.0.1:4198/__replay',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Glacier regression</title>'}));
 await page.goto('http://127.0.0.1:4198/__replay');
 const result=await page.evaluate(async({plan,duration})=>{
  const {fitToTrack,totalDuration}=await import('/src/studio/explainer/plan.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  const timed=fitToTrack(plan,duration);
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d');const stills=[];
  for(const f of [.12,.38,.64,.88]){drawExplainerFrame(ctx,timed,totalDuration(timed)*f);stills.push(canvas.toDataURL('image/jpeg',.92).split(',')[1]);}
  return {stills,review:inspectEditorialFrames(timed)};
 },{plan,duration});
 assert.equal(blocked.length,0);
 const after=result.review.metrics[0];
 for(const [i,still] of result.stills.entries())await writeFile(out+'/scene-'+(i+1)+'.jpg',Buffer.from(still,'base64'));
 await writeFile(out+'/report.json',JSON.stringify({source:'retained real Gemini plan, original measured narration timing, stills only',baseline,after,blocked},null,2));
 assert.ok(after.coverage>baseline.coverage*1.25,'Expected materially larger foreground coverage');
 assert.ok(after.motion>baseline.motion,'Foreground motion must not regress');
}finally{await browser.close();}
