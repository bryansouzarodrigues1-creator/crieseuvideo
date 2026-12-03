/** Offline, real Alex narration + actual production renderer/exporter.
 * The storyboard is authored by hand, not a Gemini result. */
import {chromium} from 'playwright';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const live=process.env.EDITORIAL_LIVE_PROOF==='1';
const short2d=process.env.EDITORIAL_SHORT_2D_PROOF==='1';
const fixture2d=process.env.EDITORIAL_SHORT_2D_FIXTURE==='1';
const supplied2d=short2d||fixture2d;
const replay=process.env.EDITORIAL_EXACT_REPLAY==='1';
const out=fixture2d?'tmp/editorial-short-2d-offline':live?'tmp/editorial-live-proof':'tmp/editorial-launch-proof';
await mkdir(out,{recursive:true});
const defaultScript="Imagine entrar em um quarto abafado, ligar o ar-condicionado e sentir o ambiente mudar. O aparelho puxa o ar quente do quarto e faz esse ar passar por uma serpentina fria. O fluido refrigerante absorve parte desse calor e circula por tubos até a unidade externa. O compressor ajuda a transportar o calor, que é liberado do lado de fora. Dentro do quarto, o ventilador devolve o ar resfriado e o ciclo continua. Por isso, o aparelho não cria frio do nada. Ele retira calor de um lugar e leva para outro.";

const supplied=live||fixture2d?JSON.parse(await readFile(out+'/plan.json','utf8')):null;
if(live&&(!supplied?.plan?.scenes?.length||(short2d?(supplied.source!=='gemini'||supplied.plan.engine!=='2d'||supplied.plan.scenes.length<2||supplied.plan.scenes.length>5):(supplied.script!=='Uma geleira desce lentamente pelo vale.'||supplied.plan.engine!=='2.5d'||supplied.plan.styleResolved!=='documentary'))))throw Error('Accepted Gemini plan required; no manual fallback.');
if(fixture2d&&(live||supplied?.source!=='engineering_fixture'||supplied?.plan?.engine!=='2d'))throw Error('Offline fixture must not be labeled Gemini.');
const script=supplied?supplied.script:defaultScript;
const replayAudio=replay?{wav:(await readFile(out+'/original-alex.wav')).toString('base64'),seconds:JSON.parse(await readFile(out+'/original-report.json','utf8')).sceneSeconds}:null;
if(replay&&(!live||!short2d||!replayAudio?.seconds?.length))throw Error('Exact Gemini replay input required.');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:412,height:915}});
 let providerRequests=0;const external=[];
 await page.route('**/*',route=>{const url=route.request().url();if(url.includes('/api/ai/')){providerRequests++;return route.abort();}if(url.startsWith('http://127.0.0.1:4198/')||url.startsWith('blob:')||url.startsWith('data:'))return route.continue();external.push(new URL(url).origin);return route.abort();});
 // Isolate the real studio modules from unrelated login/analytics initialization.
 await page.route('http://127.0.0.1:4198/__editorial-proof',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Editorial proof</title>'}));
 await page.goto('http://127.0.0.1:4198/__editorial-proof',{waitUntil:'domcontentloaded'});
 const result=await page.evaluate(async({script,supplied,short2d,replayAudio})=>{
  const {normalizePlan,fitToTrack,totalDuration}=await import('/src/studio/explainer/plan.ts');
  const {exportEditorialVideo}=await import('/src/studio/explainer/editorialExport.ts');
  const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
  const {drawExplainerFrame}=await import('/src/studio/explainer/render.ts');
  await document.fonts.ready;
  const ac=new AudioContext();
  const {synthesizeAlexInBrowser}=await import('/src/studio/components/alexBrowser.ts');
  const {assembleEditorialNarration,fitToSceneAudio}=await import('/src/studio/explainer/editorialNarration.ts');
  const part=(type,x,y,p)=>({type,x,y,anim:'none',depth:'middle',strokeWidth:0,...p});
  const rect=(x,y,w,h,color,p={})=>part('rect',x,y,{w,h,color,...p});
  const circle=(x,y,r,color,p={})=>part('circle',x,y,{r,color,...p});
  const line=(points,color,size=1)=>part('line',0,0,{points,color,stroke:color,size});
  const bg=(top,bottom,elements)=>({top,bottom,elements});
  const room=bg('#B96F45','#F7CE98',[{type:'rect',x:500,y:895,w:1000,h:210,color:'#AD754E'},{type:'rect',x:760,y:260,w:280,h:330,color:'#E8E3D4'},{type:'rect',x:760,y:260,w:250,h:300,color:'#F8C55D'}]);
  const inside=bg('#24415C','#86B2C2',[{type:'rect',x:500,y:920,w:1000,h:160,color:'#4B7185'}]);
  const cool=bg('#416A88','#C5E2E8',[{type:'rect',x:500,y:895,w:1000,h:210,color:'#789EAE'},{type:'rect',x:760,y:260,w:280,h:330,color:'#E8E3D4'},{type:'rect',x:760,y:260,w:250,h:300,color:'#A8D3E8'}]);
  const actor={id:'worker',style:{skin:'#D7A27D',hair:'#503329',shirt:'#26778B',pants:'#293A4C',haircut:'short'},action:'react',expression:'worried',facing:'right',speaking:false};
  const unit=[rect(115,-90,340,115,'#F2F5F7',{material:{kind:'linear',light:'#FFFFFF',dark:'#A5BDCD',angle:90}}),rect(115,-46,295,28,'#506779'),rect(115,-46,245,5,'#AFC7D5'),circle(251,-112,6,'#4CA875')];
  const flow=(x,y,color,dx,dy)=>circle(x,y,10,color,{motion:[{time:0,dx:0,dy:0,opacity:0},{time:.4,opacity:1},{time:2,dx,dy,opacity:1},{time:3,dx,dy,opacity:0}]});
  const scene=(text,drawing,backdrop,camera='static')=>({text,drawing,backdrop,camera,visual:'custom',composition:'authored',mood:'neutral',palette:'teal',actionDuration:4,framing:{x:0,y:0,zoom:1}});
  const scenes=[
   scene("Imagine entrar em um quarto abafado, ligar o ar-condicionado e sentir o ambiente mudar.",[rect(0,190,740,45,'#AD754E',{depth:'back'}),part('actor',-100,10,{actor,size:1.1}),...unit,circle(270,105,35,'#F49D35',{motion:[{time:0,scale:.9},{time:3,scale:1.1}]})],room),
   scene("O aparelho puxa o ar quente do quarto e faz esse ar passar por uma serpentina fria.",[...unit,...[-60,0,60].map(x=>flow(x,105,'#F4A54B',115-x,-140)),rect(0,205,700,40,'#7896A3',{depth:'back'})],inside,'push_in'),
   scene("O fluido refrigerante absorve parte desse calor e circula por tubos até a unidade externa.",[
    rect(-160,0,185,235,'#D4E5EC'),rect(180,0,185,235,'#C4D4DD'),line([[-160,-100],[-160,100],[180,100],[180,-100],[-160,-100]],'#B9783C',1.2),
    circle(-160,0,52,'#6DBBD8',{material:{kind:'radial',light:'#D8F5FF',dark:'#337A9D'}}),circle(180,0,52,'#EA9159',{material:{kind:'radial',light:'#FFE8B2',dark:'#A94B31'}}),
    flow(-160,-100,'#F5A14B',340,0),flow(-160,100,'#F5A14B',340,0)
   ],inside),
   scene("O compressor ajuda a transportar o calor, que é liberado do lado de fora.",[
    rect(0,195,740,36,'#567C82',{depth:'back'}),rect(-100,30,300,270,'#D3E2E5'),circle(-100,30,100,'#526F7E'),circle(-100,30,19,'#CAD7D9'),
    ...[0,120,240].map(rot=>part('poly',-100,30,{points:[[-100,30],[-130,-50],[-90,-61],[-78,-10]],rot,color:'#A4BAC0',group:'fan'})),
    ...[0,1,2].map(i=>flow(70,-75+i*70,'#F49D35',240,0))
   ],bg('#6C9DAE','#B4D4D7',[{type:'rect',x:500,y:875,w:1000,h:250,color:'#64826D'}]),'static'),
   scene("Dentro do quarto, o ventilador devolve o ar resfriado e o ciclo continua.",[rect(0,190,740,45,'#789EAE',{depth:'back'}),part('actor',-100,10,{actor:{...actor,action:'idle',expression:'happy'},size:1.1}),...unit,...[-30,40,110].map(x=>flow(115,-40,'#63C3E4',x-115,140))],cool,'pull_out'),
   scene("Por isso, o aparelho não cria frio do nada. Ele retira calor de um lugar e leva para outro.",[
    rect(-175,35,270,310,'#BCDCE8',{depth:'back'}),rect(175,35,270,310,'#EFC39C',{depth:'back'}),rect(0,35,24,310,'#46606C'),...unit,
    ...[0,1,2].map(i=>flow(-185,-10+i*62,'#ED9852',365,0)),...[-90,0,90].map(y=>circle(-190,y,9,'#55BFDD'))
   ],bg('#2C536B','#86A9B0',[]),'static')
  ];
  // Fan blades rotate together, never animate each part independently.
  scenes[3].groups=[{id:'fan',x:-100,y:30,motion:[{time:0,rotation:0},{time:4,rotation:360,ease:'linear'}]}];
  const untimed={...(supplied?supplied.plan:normalizePlan({title:'Como o ar-condicionado funciona',scenes},script,'9:16')),engine:short2d?'2d':'2.5d'};
  if(untimed.scenes.map(s=>s.text).join(' ')!==script)throw Error('Narration does not match storyboard.');
  const clips=[];
  if(!replayAudio)for(const scene of untimed.scenes){
    const file=await synthesizeAlexInBrowser({text:scene.text,speed:1,signal:AbortSignal.timeout(300000)});
    clips.push(await ac.decodeAudioData(await file.arrayBuffer()));
  }
  const sceneSeconds=replayAudio?replayAudio.seconds:clips.map(c=>c.duration);
  const {plan,track}=replayAudio?{plan:fitToSceneAudio(untimed,sceneSeconds),track:await ac.decodeAudioData(Uint8Array.from(atob(replayAudio.wav),c=>c.charCodeAt(0)).buffer)}:assembleEditorialNarration(untimed,clips,ac);
  // Save a standard PCM WAV of the actual concatenated track for inspection.
  const wav=new Uint8Array(44+track.length*2*track.numberOfChannels),dv=new DataView(wav.buffer);
  const ascii=(at,text)=>{for(let i=0;i<text.length;i++)wav[at+i]=text.charCodeAt(i);};
  ascii(0,'RIFF');dv.setUint32(4,wav.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,track.numberOfChannels,true);dv.setUint32(24,track.sampleRate,true);dv.setUint32(28,track.sampleRate*track.numberOfChannels*2,true);dv.setUint16(32,track.numberOfChannels*2,true);dv.setUint16(34,16,true);ascii(36,'data');dv.setUint32(40,wav.length-44,true);
  const channels=Array.from({length:track.numberOfChannels},(_,i)=>track.getChannelData(i));
  for(let i=0;i<track.length;i++)for(let ch=0;ch<channels.length;ch++){const v=Math.max(-1,Math.min(1,channels[ch][i]));dv.setInt16(44+(i*channels.length+ch)*2,Math.round(v*(v<0?32768:32767)),true);}
  await ac.close();
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const context=canvas.getContext('2d');
  const review=inspectEditorialFrames(plan),stills=[];
  let cursor=0;for(const seconds of sceneSeconds){drawExplainerFrame(context,plan,cursor+seconds*.5);stills.push(canvas.toDataURL('image/jpeg',.9).split(',')[1]);cursor+=seconds;}
  const video=await exportEditorialVideo({plan,track,canvas});
  let binary='';const b=new Uint8Array(await video.blob.arrayBuffer());for(let i=0;i<b.length;i+=8192)binary+=String.fromCharCode(...b.subarray(i,i+8192));
  let voiceBinary='';for(let i=0;i<wav.length;i+=8192)voiceBinary+=String.fromCharCode(...wav.subarray(i,i+8192));
  return {wav:btoa(voiceBinary),video:btoa(binary),extension:video.filenameExtension,frames:video.frames,fps:video.fps,voiceSeconds:track.duration,timelineSeconds:totalDuration(plan),sceneSeconds,review,stills};
 },{script,supplied,short2d:supplied2d,replayAudio});
 assert.equal(providerRequests,0);
 const externalSpeech=external;
 await writeFile(out+'/network.json',JSON.stringify({blockedExternal:external,blockedNonFont:externalSpeech},null,2));
 assert.equal(externalSpeech.length,0,'Unexpected external request during studio proof');
 await writeFile(out+'/alex.wav',Buffer.from(result.wav,'base64'));
 assert.ok(Math.abs(result.voiceSeconds-result.timelineSeconds)<.001);
 assert.equal(result.frames,Math.round((result.timelineSeconds+.35)*30));
 assert.ok(Math.abs(result.sceneSeconds.reduce((a,b)=>a+b,0)-result.voiceSeconds)<.001);
 if(!live&&!fixture2d){assert.equal(result.sceneSeconds.length,6);assert.ok(result.voiceSeconds>=25&&result.voiceSeconds<=50,'Expected a roughly 30-second six-scene video.');}
 assert.ok(Buffer.from(result.video,'base64').length>10000);
 await writeFile(out+'/'+(fixture2d?'motion-2d-fixture':live?'documentario-geleira':'ar-condicionado')+'.'+result.extension,Buffer.from(result.video,'base64'));
 for(const [i,still] of result.stills.entries())await writeFile(out+'/scene-'+(i+1)+'.jpg',Buffer.from(still,'base64'));
 await writeFile(out+'/report.json',JSON.stringify({script,source:replay?'exact accepted Gemini plan and recorded Alex audio; updated renderer, no new inference':fixture2d?'engineering fixture, NOT Gemini; real local Alex audio and production 2D renderer/exporter':live?'accepted Gemini plan, real local Alex audio, production renderer and exporter':'manual authored storyboard, real local Alex audio, production renderer and exporter',direction:supplied?.plan?.direction??null,styleResolved:supplied?.plan?.styleResolved??null,styleSummary:supplied?.plan?.styleSummary??null,voiceSeconds:result.voiceSeconds,timelineSeconds:result.timelineSeconds,sceneSeconds:result.sceneSeconds,frames:result.frames,fps:result.fps,extension:result.extension,review:result.review,providerRequests,limitations:live?'desktop Chromium; approximate word timings; visual quality requires review':'desktop Chromium; exact clip boundaries, approximate word timings; manual storyboard, not Gemini output'},null,2));
}finally{await browser.close();}
