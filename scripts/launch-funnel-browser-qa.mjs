/** Visual / conversion QA for the public CrieSeuVideo prelaunch page.
 * Uses the real Vite/TanStack browser page. No AI calls, no purchases.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

const base = 'http://127.0.0.1:4198';
const out = path.resolve('tmp/mobile-touch-scroll');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report = [];

async function checkPlayback(page,gallery,id,item) {
  // One active video at a time. Use its exact title from the catalogue, not card order.
  const titles={
    'motion-01':'Ideias em Movimento','camadas-02':'Mundos em Camadas',
    'dimensao-03':'Uma Nova Dimensão','historias-04':'Histórias que Ganham Vida',
    'imaginacao-05':'Além da Imaginação','cabos':'Cabos submarinos','pc':'Otimize o PC',
    '999':'Poder dos 999','cidade':'A Cidade dos Três Pulos','luz':'A Última Luz da Rua',
    'rev-02':'Demonstrativo 02 original','rev-02-narrado':'Demonstrativo 02 narrado',
    'rev-03':'Demonstrativo 03 original','rev-04':'Demonstrativo 04 original',
    'rev-04-v2':'Demonstrativo 04 V2'
  };
  assert.ok(titles[id],'Unknown reference: '+id);
  await gallery.getByRole('button',{name:'Reproduzir '+titles[id],exact:true}).click();
  const video=gallery.locator('video');
  await video.waitFor();
  assert.equal(await video.count(),1,'Only one active reference video at once');
  assert.equal(await video.getAttribute('src'),'/referencias/'+id+'.mp4');
  await page.waitForFunction(() => {
    const v=document.querySelector('#exemplos video');
    if(!v) return false;
    if(v.error) throw new Error(v.error.message || 'Media error '+v.error.code);
    return v.readyState>=2 && Number.isFinite(v.duration) &&
      v.videoWidth>0 && v.videoHeight>0 && v.currentTime>=0.2 && !v.paused &&
      (!v.getVideoPlaybackQuality || v.getVideoPlaybackQuality().totalVideoFrames>0);
  },undefined,{timeout:20000});
  const played=await video.evaluate(v=>({
    duration:v.duration, width:v.videoWidth, height:v.videoHeight, playedSeconds:v.currentTime,
    decodedFrames:v.getVideoPlaybackQuality?.().totalVideoFrames ?? null
  }));
  assert.ok(Math.abs(played.duration-item.duration)<1,'Duration mismatch: '+id);
  assert.equal(played.width,item.width,'Width mismatch: '+id);
  assert.equal(played.height,item.height,'Height mismatch: '+id);
  await video.evaluate(v=>v.pause());
  return {id,...played};
}
try {
 for (const width of [360,390,768,1440]) {
  const height = width > 800 ? 900 : 844;
  const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('heading',{name:/Sua ideia merece virar vídeo/i}).waitFor({timeout:30000});
  const hero = page.locator('.csv2-hero');
  const benefits = page.locator('.csv2-benefit-card');
  assert.equal(await benefits.count(),4,'Must explain four concrete individual benefits');
  const group = page.locator('#grupo a[href*="chat.whatsapp.com"]');
  assert.equal(await group.count(),1,'Invite after product description missing');
  const actual = await group.getAttribute('href');
  assert.ok(actual?.includes('Jba8u5eY9heEw9fGj9rnCg'),'Wrong WhatsApp group invite');
  const positions = await page.evaluate(() => {
    const a=document.querySelector('.csv2-benefits');
    const b=document.querySelector('#grupo');
    const c=document.querySelector('.csv2-hero');
    return {
      hero:a?.getBoundingClientRect().top ?? null,
      benefitsTop:a?.getBoundingClientRect().top ?? null,
      groupTop:b?.getBoundingClientRect().top ?? null,
      heroBottom:c?.getBoundingClientRect().bottom ?? null,
      scrollWidth:document.documentElement.scrollWidth,
      viewportWidth:document.documentElement.clientWidth,
    };
  });
  assert.ok(positions.groupTop>positions.benefitsTop,'Group CTA must come after the benefits');
  assert.ok(positions.scrollWidth<=positions.viewportWidth+3,
    'Horizontal overflow at '+width+': '+JSON.stringify(positions));
  assert.equal(await page.locator('.csv2-showcase').count(),1,'Visual hero showcase missing');
  assert.ok((await page.locator('.csv2-illustration-note').innerText()).includes('ilustrativa'),
    'Illustration cannot be confused with a rendered customer video');
  assert.ok((await page.locator('h1').innerText()).includes('virar vídeo'),
    'Primary promise is unclear');
  const priceText = (await page.locator('main').innerText()).toLowerCase();
  assert.ok(!priceText.includes('100 vídeos')&&!priceText.includes('qualquer nicho'),
    'Unsubstantiated marketing claim');
  const link = page.getByRole('link',{name:/Descubra o que você pode criar/i});
  assert.equal(await link.getAttribute('href'),'#beneficios');
  const login=page.getByRole('link',{name:/Entrar \/ Criar conta|Abrir meu estúdio/i}).first();
  assert.equal(await login.getAttribute('href'),'/estudio');
  const gallery=page.locator('#exemplos');
  assert.equal(await gallery.locator('.csv2-ref-card').count(),5,'Five method references required');
  // An empty manifest is acceptable for development, never evidence that media plays.
  const manifestResponse=await page.request.get(base+'/referencias/manifest.json');
  assert.ok(manifestResponse.ok(),'Reference manifest must be served');
  const manifest=await manifestResponse.json();
  assert.ok(Array.isArray(manifest.items),'Invalid reference manifest');
  const expectedIds=['motion-01','camadas-02','dimensao-03','historias-04','imaginacao-05','cabos','pc','999','cidade','luz','rev-02','rev-02-narrado','rev-03','rev-04','rev-04-v2'];
  const mediaReady=manifest.items.length>0;
  const playback=[];
  if(mediaReady){
    assert.deepEqual(manifest.items.map(item=>item.id).sort(),expectedIds.sort(),'All 15 unique reference videos required');
    for(const item of manifest.items){
      assert.ok(Number.isFinite(item.duration)&&item.duration>0&&typeof item.audio==='boolean','Invalid media metadata: '+item.id);
      if(width===360){
        for(const [extension,signature] of [['mp4','ftyp'],['jpg','jpeg']]){
          const response=await page.request.get(base+'/referencias/'+item.id+'.'+extension,{headers:{Range:'bytes=0-63'}});
          assert.ok(response.ok(),'Missing reference media: '+item.id+'.'+extension);
          const bytes=await response.body();
          if(signature==='ftyp')assert.equal(bytes.toString('ascii',4,8),'ftyp','Invalid MP4: '+item.id);
          else assert.equal(bytes.subarray(0,2).toString('hex'),'ffd8','Invalid JPEG: '+item.id);
        }
      }
    }
    const batches=[
      {name:'Cinco estilos',ids:['motion-01','camadas-02','dimensao-03','historias-04','imaginacao-05']},
      {name:'Outros projetos',ids:['cabos','pc','999','cidade','luz']},
      {name:'Histórico de revisões',ids:['rev-02','rev-02-narrado','rev-03','rev-04','rev-04-v2']}
    ];
    for(const {name,ids} of (width===1440 ? batches : [{name:'Cinco estilos',ids:['motion-01']}])) {
      await gallery.getByRole('button',{name,exact:true}).click();
      assert.equal(await gallery.locator('video').count(),0,'Switching category must stop the active player');
      for(const id of ids) {
        playback.push(await checkPlayback(page,gallery,id,manifest.items.find(item=>item.id===id)));
      }
    }
    if(width===1440) assert.equal(playback.length,15,'Every reference must actually play');
  }else{
    await gallery.getByText('O catálogo está disponível. Os arquivos de vídeo ainda não foram publicados neste ambiente.').waitFor();
    assert.equal(await gallery.locator('video').count(),0,'No fake playback without media');
  }
  for (const name of ['Outros projetos','Histórico de revisões','Cinco estilos']) {
    const filter=gallery.getByRole('button',{name,exact:true});
    await filter.click();
    assert.equal(await filter.getAttribute('aria-pressed'),'true');
    assert.equal(await gallery.locator('.csv2-ref-card').count(),5);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+3),'Gallery horizontal overflow');
  await page.screenshot({path:path.join(out,`launch-${width}px.png`),fullPage:true});
  assert.deepEqual(errors,[],'Browser errors on '+width);
  report.push({width,passed:true,benefits:await benefits.count(),horizontalOverflow:false,mediaReady,playback,errors});
  await page.close();
 }
 await writeFile(path.join(out,'launch-report.json'),JSON.stringify({
  passed:true,layoutWidths:[360,390,768,1440],referencePlaybackVerified:report.some(r=>r.playback.length===15),report,
  note:'Validates responsive layout, links, media signatures, and decoded playback for 15 references at desktop width (first reference at each other viewport). An empty manifest is not a media release approval; full-length playback, audible quality, paid checkout, live OAuth and live deployment are not tested.'
 },null,2));
 console.log('PASS: red conversion landing responsive at 360/390/768/1440; four benefits; group after product; no misleading claims');
} finally { await browser.close(); }
