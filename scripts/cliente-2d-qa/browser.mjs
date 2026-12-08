import {createRequire} from 'node:module';
import {readFile,stat,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const qaRequire=createRequire(process.env.CSV_QA_DEPS+'/package.json');
const {chromium}=qaRequire('playwright');
const out='tmp/cliente-2d';
const session=JSON.parse(await readFile(out+'/session.json','utf8'));
const studio='http://127.0.0.1:4186',auth='http://127.0.0.1:4319';
const replay=process.env.CSV_QA_CASE==='copo';
const texts=replay
  ? ['O copo com gelo fica molhado porque o vapor do ar esfria e vira gotinhas no vidro.']
  : ['Um barquinho de papel desceu o riacho e ficou preso entre duas pedras.',
     'A corrente fez o barco girar, soltou a proa e levou o barquinho adiante.'];
const script=texts.join(' ');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const json=(name,data)=>writeFile(out+'/'+name+'.json',JSON.stringify(data,null,2));

try {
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
  await page.waitForLoadState('networkidle',{timeout:15000});
  await page.getByRole('button',{name:'Motion 2D',exact:true}).click();
  await page.locator('#ex-script').fill(script);
  assert.equal(await page.locator('#ex-direction-style').inputValue(),'auto');

  const matches=(r,stage,index)=>new URL(r.url()).pathname==='/api/ai/explainer-plan'&&
    r.request().method()==='POST'&&(r.request().postDataJSON()?.action??'direction')===stage&&
    r.request().postDataJSON()?.commercial?.scene===index;
  const directions=[],assessments=[];
  let reviewRecord;
  for(const [i,text] of texts.entries()){
    const index=i+1;
    const direction=page.waitForResponse(r=>matches(r,'direction',index),{timeout:155000});
    const review=i===0?page.waitForResponse(r=>matches(r,'reviewStoryboard',index),{timeout:285000}).catch(error=>error):null;
    await page.locator('.explainer-generate').click();
    const generated=await direction;
    const sent=generated.request().postDataJSON();
    assert.equal(sent.script,text);
    assert.equal(sent.engine,'2d');
    assert.deepEqual(sent.direction,{style:'auto',brief:''});
    assert.equal(sent.commercial.fullScript,script);
    const result=await generated.json();
    directions.push({status:generated.status(),...result});
    await json('direcao',directions);
    if(!generated.ok())throw Error('Direção '+generated.status()+' da cena '+index+' '+result.error);
    assert.equal(result.source,'gemini');
    assert.equal(result.plan.scenes.length,1);
    assert.equal(result.plan.scenes[0].text,text);
    const initial=result.plan.scenes[0].shots;
    assert.ok(initial.length>=2&&initial.length<=3);
    assert.equal(initial.map(shot=>shot.text).join(' '),text);

    if(review){
      const reviewed=await review;
      if(reviewed instanceof Error)throw reviewed;
      const sentReview=reviewed.request().postDataJSON();
      assert.deepEqual(sentReview.commercial,sent.commercial);
      assert.equal(sentReview.images.length,initial.length);
      for(const [shot,jpeg] of sentReview.images.entries())
        await writeFile(out+'/tomada-'+(shot+1)+'.jpg',Buffer.from(jpeg,'base64'));
      const resultReview=await reviewed.json();
      reviewRecord={status:reviewed.status(),...resultReview};
      await json('revisao',reviewRecord);
      if(!reviewed.ok())throw Error('Revisão '+reviewed.status()+' '+resultReview.error);
      assert.equal(resultReview.source,'gemini');
    }

    const plan=i===0?(reviewRecord?.plan??result.plan):result.plan;
    const assessment=await page.evaluate(async plan=>{
      const {inspectEditorialFrames}=await import('/src/studio/explainer/editorialReview.ts');
      return inspectEditorialFrames(plan);
    },plan);
    assessments.push(assessment);
    await json('quality',assessments);
    console.log('Revisão de quadros',index,JSON.stringify(assessment));
    assert.deepEqual(assessment.issues,[]);
    await page.getByRole('button',{name:'Aprovar cena '+index,exact:true}).click();
    await page.getByText('2 vídeos disponíveis de teste').waitFor();
    const saved=await page.evaluate(({script,i})=>JSON.parse(localStorage.getItem('stickstory-projects-v1'))
      .find(project=>project.batch?.script===script)?.batch?.plans[i]?.scenes[0],{script,i});
    assert.deepEqual(saved.shots,plan.scenes[0].shots);
  }

  let voice='unavailable';
  if(process.env.CSV_QA_ALEX==='success'){
    await page.getByRole('button',{name:'Gerar Alex sincronizado por cena',exact:true}).click();
    const voiceReady=page.getByText('Narração Alex gerada neste aparelho e adicionada ao vídeo.',{exact:true});
    const voiceError=page.getByText(/Nenhum fallback pago foi acionado/);
    try{
      const ready=await Promise.race([
        voiceReady.waitFor({timeout:140000}).then(()=>true),
        voiceError.waitFor({timeout:140000}).then(()=>false),
      ]);
      voice=ready?'alex':'error';
    }catch{
      voice='timeout';
      const cancel=page.getByRole('button',{name:'Cancelar geração no navegador',exact:true});
      if(await cancel.count())await cancel.click();
    }
  }
  await json('voz',{voice});
  const event=page.waitForEvent('download',{timeout:90000});
  await page.getByRole('button',{name:'Baixar vídeo completo',exact:true}).click();
  const download=await event;
  const ext=download.suggestedFilename().split('.').at(-1);
  assert.ok(['mp4','webm'].includes(ext));
  await download.saveAs(out+'/exportado.'+ext);
  assert.ok((await stat(out+'/exportado.'+ext)).size>3000);

  const calls=JSON.parse(await readFile(out+'/provider.json','utf8')).calls;
  assert.deepEqual(calls.map(x=>x.stage),replay?['direction','review']:['direction','review','direction']);
  assert.ok(calls.every(x=>x.status===200));
  assert.equal(calls[0].source,replay?'recorded-gemini':'live-gemini');
  assert.equal(calls[1].source,replay?'recorded-gemini':'live-gemini');
  if(replay)assert.equal(reviewRecord?.review?.changed,true);
  assert.ok(calls[1].imageCount>=2);
  console.log('Vídeo completo exportado. Blocos:',texts.length,'Voz:',voice,'Revisão alterou:',reviewRecord?.review?.changed);
}finally{
  await browser.close();
}
