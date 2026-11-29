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
  // Separate hand-authored regression (not a new Gemini generation).
  const {normalizePlan}=await import('/src/studio/explainer/plan.ts');
  const immersive=[];
  for(const aspect of ['9:16','16:9']){
    const portrait=aspect==='9:16',halfW=portrait?315:560,halfH=portrait?560:315;
    const poly=(depth,color,points)=>({type:'poly',depth,color,points,anim:'none',strokeWidth:0});
    const raw={scenes:[{text:'O gelo avança pelo vale.',visual:'custom',composition:'authored',stage:'immersive',camera:'static',mood:'neutral',palette:'teal',backdrop:{top:'#9EC8D8',bottom:'#2D5063',elements:[]},drawing:[
      poly('back','#416575',[[-560,-halfH*.45],[-halfW*.35,-halfH*.85],[0,-halfH*.35],[halfW*.55,-halfH*.8],[560,-halfH*.4],[560,560],[-560,560]]),
      poly('middle','#283F4A',[[-560,-halfH*.15],[-halfW*.5,-halfH*.35],[-halfW*.2,0],[-halfW*.45,halfH*.55],[-560,560]]),
      poly('middle','#344F5C',[[560,-halfH*.3],[halfW*.6,-halfH*.4],[halfW*.2,0],[halfW*.45,halfH*.7],[560,560]]),
      {...poly('middle','#83D6E8',[[-90,-halfH*.45],[65,-halfH*.45],[100,-halfH*.1],[65,halfH*.18],[-100,halfH*.18],[-65,-halfH*.1]]),motion:[{time:0,dx:0,dy:0},{time:2,dx:12,dy:45,ease:'linear'}]},
      {...poly('middle','#D9F7FF',[[-70,-halfH*.4],[30,-halfH*.4],[58,-halfH*.1],[20,halfH*.12],[-60,halfH*.12]]),motion:[{time:0},{time:2,dx:12,dy:45,ease:'linear'}]},
      poly('front','#182E39',[[-560,halfH*.5],[-halfW*.55,halfH*.44],[-halfW*.28,halfH*.8],[0,560],[-560,560]]),
      poly('front','#142A35',[[560,halfH*.45],[halfW*.45,halfH*.5],[halfW*.18,560],[560,560]])
    ]}]};
    const scene={...fitToTrack(normalizePlan(raw,'O gelo avança pelo vale.',aspect),3),engine:'2.5d'};
    canvas.width=portrait?720:1280;canvas.height=portrait?1280:720;
    const cx=canvas.getContext('2d');
    drawExplainerFrame(cx,scene,1,'background');const bg=cx.getImageData(0,0,canvas.width,canvas.height).data;
    drawExplainerFrame(cx,scene,1,'art');const art=cx.getImageData(0,0,canvas.width,canvas.height).data;
    const diff=(x,y)=>{const p=(y*canvas.width+x)*4;return Math.abs(art[p]-bg[p])+Math.abs(art[p+1]-bg[p+1])+Math.abs(art[p+2]-bg[p+2])>30;};
    const edgeHits=[0,canvas.width-1].every(x=>diff(x,Math.floor(canvas.height*.65)));
    drawExplainerFrame(cx,scene,1);
    immersive.push({aspect,edgeHits,review:inspectEditorialFrames(scene),still:canvas.toDataURL('image/jpeg',.92).split(',')[1]});
  }
  return {stills,review:inspectEditorialFrames(timed),immersive};
 },{plan,duration});
 assert.equal(blocked.length,0);
 const after=result.review.metrics[0];
 for(const [i,still] of result.stills.entries())await writeFile(out+'/scene-'+(i+1)+'.jpg',Buffer.from(still,'base64'));
 await writeFile(out+'/report.json',JSON.stringify({source:'retained real Gemini plan, original measured narration timing, stills only',baseline,after,blocked},null,2));
 assert.ok(after.coverage>baseline.coverage*1.25,'Expected materially larger foreground coverage');
 assert.ok(after.motion>baseline.motion,'Foreground motion must not regress');
 for(const entry of result.immersive){
  const suffix=entry.aspect==='9:16'?'vertical':'horizontal';
  await writeFile(out+'/immersive-'+suffix+'.jpg',Buffer.from(entry.still,'base64'));
  assert.ok(entry.edgeHits,'World geometry must touch both frame edges: '+suffix);
  assert.ok(entry.review.metrics[0].motion>.004,'Immersive foreground must move');
 }
 await writeFile(out+'/immersive-report.json',JSON.stringify(result.immersive.map(({still,...rest})=>rest),null,2));
}finally{await browser.close();}
