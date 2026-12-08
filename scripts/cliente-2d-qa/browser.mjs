import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,stat,writeFile} from 'node:fs/promises';
const qaRequire=createRequire(process.env.CSV_QA_DEPS+'/package.json');
const {chromium}=qaRequire('playwright');
const out='tmp/cliente-2d';
const session=JSON.parse(await readFile(out+'/session.json','utf8'));
const script='O copo com gelo fica molhado porque o vapor do ar esfria e vira gotinhas no vidro.';
const studio='http://127.0.0.1:4186',auth='http://127.0.0.1:4319';
const save=(name,data)=>writeFile(out+'/'+name+'.json',JSON.stringify(data,null,2));
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});

try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin===studio||url.origin===auth||['blob:','data:'].includes(url.protocol)?route.continue():route.abort();
 });
 page.on('dialog',dialog=>dialog.accept());
 await page.addInitScript(value=>{
  if(location.origin==='http://127.0.0.1:4186')localStorage.setItem('sb-127-auth-token',JSON.stringify(value));
 },session);
 await page.goto(studio+'/estudio',{waitUntil:'domcontentloaded'});
 await page.getByText('3 vídeos disponíveis de teste').waitFor({timeout:55000});
 await page.locator('#ex-script').waitFor();
 await page.getByRole('button',{name:'Motion 2D',exact:true}).click();
 await page.locator('#ex-script').fill(script);
 assert.equal(await page.locator('#ex-direction-style').inputValue(),'auto');

 const isStage=(r,stage)=>new URL(r.url()).pathname==='/api/ai/explainer-plan'&&
  r.request().method()==='POST'&&(r.request().postDataJSON()?.action??'artwork')===stage;
 const artistic=page.waitForResponse(r=>isStage(r,'artwork'),{timeout:200000});
 const motion=page.waitForResponse(r=>isStage(r,'animateArtwork'),{timeout:325000}).catch(error=>error);
 await page.locator('.explainer-generate').click();

 const artResponse=await artistic;
 const submitted=artResponse.request().postDataJSON();
 assert.deepEqual(submitted.direction,{style:'auto',brief:''});
 assert.equal(submitted.script,script);
 assert.equal(submitted.artworkFirst,true);
 const {artworkSeal,...art}=await artResponse.json();
 await save('direcao',{status:artResponse.status(),...art});
 if(!artResponse.ok())throw Error('Ilustração '+artResponse.status()+' '+art.error);
 assert.ok(artworkSeal);
 assert.equal(art.source,'gemini');
 const shots=art.plan.scenes[0].shots;
 assert.equal(shots.map(s=>s.text).join(' '),script);
 assert.ok(shots.length>=2&&shots.length<=3);
 assert.ok(shots.every(shot=>shot.drawing.every(s=>s.anim==='none'&&!s.motion)&&
   (shot.groups??[]).every(g=>g.motion.length===1)));

 const animated=await motion;
 if(animated instanceof Error)throw animated;
 const sent=animated.request().postDataJSON();
 assert.deepEqual(sent.artwork,art.plan);
 assert.equal(sent.artworkSeal,artworkSeal);
 assert.equal(sent.images.length,shots.length);
 for(const [i,img] of sent.images.entries())await writeFile(out+'/ilustracao-'+(i+1)+'.jpg',Buffer.from(img,'base64'));
 const result=await animated.json();
 await save('animacao',{status:animated.status(),...result});
 if(!animated.ok())throw Error('Animação '+animated.status()+' '+result.error);
 assert.equal(result.source,'gemini');
 assert.ok(result.artworkReview);
 const freeze=shot=>({...shot,drawing:shot.drawing.map(({motion,...shape})=>shape),
   groups:shot.groups?.map(({motion,...group})=>group)});
 assert.deepEqual(result.plan.scenes[0].shots.map(freeze),shots.map(freeze));
 const assessment=await page.evaluate(async plan=>{
   const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
   return inspectEditorialFrames(plan);
 },result.plan);
 await save('quality',assessment);
 assert.deepEqual(assessment.issues,[]);

 await page.getByRole('button',{name:'Aprovar cena 1',exact:true}).click();
 await page.getByText('2 vídeos disponíveis de teste').waitFor();
 const bills=JSON.parse(await readFile(out+'/carteira.json','utf8'));
 assert.deepEqual(bills,[
  {kind:'direction',committed:false,balance:3,completed:0},
  {kind:'direction',committed:true,balance:2,completed:1},
 ]);

 let voice='unavailable';
 if(process.env.CSV_QA_ALEX==='success'){
  await page.getByRole('button',{name:'Gerar Alex sincronizado por cena',exact:true}).click();
  const ok=page.getByText('Narração Alex gerada neste aparelho e adicionada ao vídeo.',{exact:true});
  const bad=page.getByText(/Nenhum fallback pago foi acionado/);
  try{
   voice=await Promise.race([ok.waitFor({timeout:140000}).then(()=>true),bad.waitFor({timeout:140000}).then(()=>false)])?'alex':'error';
  }catch{
   voice='timeout';
   const cancel=page.getByRole('button',{name:'Cancelar geração no navegador',exact:true});
   if(await cancel.count())await cancel.click();
  }
 }
 await save('voz',{voice});
 const event=page.waitForEvent('download',{timeout:90000});
 await page.getByRole('button',{name:'Baixar vídeo completo',exact:true}).click();
 const download=await event;
 const ext=download.suggestedFilename().split('.').at(-1);
 assert.ok(['mp4','webm'].includes(ext));
 await download.saveAs(out+'/exportado.'+ext);
 assert.ok((await stat(out+'/exportado.'+ext)).size>3000);

 const provider=JSON.parse(await readFile(out+'/provider.json','utf8'));
 assert.deepEqual(provider,{real:process.env.CSV_ART_RUN_MODE!=='gravado',calls:[
   {stage:'artwork',images:0,status:200},
   {stage:'animation',images:shots.length,status:200},
 ]});
 console.log('Arte Gemini preservada. Carteira validada nas duas etapas. Vídeo exportado.',{shots:shots.length,voice});
}finally{
 await browser.close();
}
