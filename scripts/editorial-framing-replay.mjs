// Re-render the exact accepted Gemini plan with its recorded local Alex WAV.
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const input='tmp/editorial-replay-input',out='tmp/editorial-replay';
await mkdir(out,{recursive:true});
const supplied=JSON.parse(await readFile(input+'/plan.json','utf8'));
const provider=JSON.parse(await readFile(input+'/provider.json','utf8'));
const baseline=JSON.parse(await readFile(input+'/report.json','utf8'));
const wav=(await readFile(input+'/alex.wav')).toString('base64');
assert.equal(provider.status,'accepted');assert.equal(provider.calls,1);
assert.equal(supplied.script,'Uma geleira desce lentamente pelo vale.');
assert.equal(supplied.plan.engine,'2.5d');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();const blocked=[];
 await page.route('**/*',route=>{const u=route.request().url();if(u.startsWith('http://127.0.0.1:4198/')&&!u.includes('/api/ai/'))return route.continue();if(u.startsWith('blob:')||u.startsWith('data:'))return route.continue();blocked.push(u);return route.abort();});
 await page.route('http://127.0.0.1:4198/__replay',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Exact replay</title>'}));
 await page.goto('http://127.0.0.1:4198/__replay');
 const result=await page.evaluate(async({supplied,wav})=>{
  const {fitToTrack,totalDuration}=await import('/src/studio/explainer/plan.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  const {exportEditorialVideo}=await import('/src/studio/explainer/editorialExport.ts');
  const ac=new AudioContext();const track=await ac.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer);await ac.close();
  const plan=fitToTrack(supplied.plan,track.duration);
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d');const stills=[];
  for(const f of [.12,.38,.64,.88]){drawExplainerFrame(ctx,plan,totalDuration(plan)*f);stills.push(canvas.toDataURL('image/jpeg',.92).split(',')[1]);}
  const video=await exportEditorialVideo({plan,track,canvas});const bytes=new Uint8Array(await video.blob.arrayBuffer());let b='';for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {stills,review:inspectEditorialFrames(plan),video:btoa(b),frames:video.frames,fps:video.fps,extension:video.filenameExtension,duration:track.duration};
 },{supplied,wav});
 assert.equal(blocked.length,0);
 assert.equal(result.frames,baseline.frames);
 const before=baseline.review.metrics[0].coverage,after=result.review.metrics[0].coverage;
 for(const [i,still] of result.stills.entries())await writeFile(out+'/scene-'+(i+1)+'.jpg',Buffer.from(still,'base64'));
 await writeFile(out+'/geleira-replay.'+result.extension,Buffer.from(result.video,'base64'));
 await writeFile(out+'/report.json',JSON.stringify({source:'same accepted Gemini plan and same real Alex WAV, no new inference',baseline:baseline.review.metrics[0],after:result.review.metrics[0],frames:result.frames,fps:result.fps,duration:result.duration,extension:result.extension,blocked},null,2));
 assert.ok(after>before*1.25,'Expected materially larger foreground coverage');
}finally{await browser.close();}
