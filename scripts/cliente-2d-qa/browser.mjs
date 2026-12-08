import { createRequire } from 'node:module';
import { readFile, stat, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const qaRequire = createRequire(process.env.CSV_QA_DEPS + '/package.json');
const { chromium } = qaRequire('playwright');
const session = JSON.parse(await readFile('tmp/cliente-2d/session.json', 'utf8'));
const out = 'tmp/cliente-2d';
const studio = 'http://127.0.0.1:4186';
const auth = 'http://127.0.0.1:4319';
const script = 'O copo com gelo fica molhado porque o vapor do ar esfria e vira gotinhas no vidro.';

const browser = await chromium.launch({
  headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'],
  ...(process.env.CSV_CHROMIUM ? { executablePath: process.env.CSV_CHROMIUM } : {}),
});
try {
  const page = await browser.newPage({
    viewport:{width:390,height:844}, isMobile:true, hasTouch:true, acceptDownloads:true,
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === studio || url.origin === auth || ['blob:', 'data:'].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  page.on('dialog', (dialog) => dialog.accept());
  await page.addInitScript((value) => {
    if (location.origin === 'http://127.0.0.1:4186') localStorage.setItem('sb-127-auth-token', JSON.stringify(value));
  }, session);
  await page.goto(studio + '/estudio', {waitUntil:'domcontentloaded'});
  await page.getByText('3 vídeos disponíveis de teste').waitFor({timeout:55000});
  await page.locator('#ex-script').waitFor();
  await page.waitForLoadState('networkidle', {timeout:15000});
  await page.getByRole('button', {name:'Motion 2D',exact:true}).click();
  await page.locator('#ex-script').fill(script);
  assert.equal(await page.locator('#ex-direction-style').inputValue(), 'auto');

  const matches = (r, stage) => new URL(r.url()).pathname === '/api/ai/explainer-plan' &&
    r.request().method() === 'POST' && (r.request().postDataJSON()?.action ?? 'direction') === stage;
  const responsePromise = page.waitForResponse(r => matches(r, 'direction'), {timeout:155000});
  const reviewPromise = page.waitForResponse(r => matches(r, 'reviewStoryboard'), {timeout:285000}).catch(error=>error);
  await page.locator('.explainer-generate').click();
  const response = await responsePromise;
  const sent = response.request().postDataJSON();
  assert.equal(sent.script, script);
  assert.equal(sent.engine, '2d');
  assert.deepEqual(sent.direction, {style:'auto',brief:''});
  assert.equal(sent.commercial.scene, 1);

  const result = await response.json();
  await writeFile(out + '/direcao.json', JSON.stringify({status:response.status(),...result},null,2));
  if (!response.ok()) throw Error('Direção ' + response.status() + ' ' + result.error);
  assert.equal(result.source, 'gemini');
  assert.equal(result.plan.scenes.length, 1);
  assert.equal(result.plan.scenes[0].text, script);
  const shots = result.plan.scenes[0].shots;
  assert.ok(shots.length >= 2 && shots.length <= 3);
  assert.equal(shots.map(s=>s.text).join(' '),script);

  const reviews = await reviewPromise;
  if (reviews instanceof Error) throw reviews;
  const checked = reviews.request().postDataJSON();
  assert.equal(checked.images.length,shots.length);
  assert.deepEqual(checked.commercial,sent.commercial);
  for(const [i,pair] of checked.images.entries()) {
    await writeFile(out + '/tomada-' + (i+1) + '.jpg',Buffer.from(pair,'base64'));
  }
  const review = await reviews.json();
  await writeFile(out + '/revisao.json', JSON.stringify({status:reviews.status(),...review},null,2));
  if (!reviews.ok()) throw Error('Revisão ' + reviews.status() + ' ' + review.error);
  assert.equal(review.source,'gemini');

  const candidate=review.plan??result.plan;
  const baseline=JSON.parse(await readFile('scripts/cliente-2d-qa/baseline.json','utf8'));
  const quality = await page.evaluate(async ({plan, baseline}) => {
    const {inspectEditorialFrames} = await import('/src/studio/explainer/editorialReview.ts');
    return {baseline:inspectEditorialFrames(baseline), revised:inspectEditorialFrames(plan)};
  }, {plan:candidate,baseline});
  await writeFile(out + '/quality.json', JSON.stringify(quality,null,2));
  console.log(JSON.stringify(quality));
  assert.deepEqual(quality.revised.issues,[]);

  await page.getByRole('button',{name:'Aprovar cena 1',exact:true}).click();
  await page.getByText('2 vídeos disponíveis de teste').waitFor();
  const chosen=await page.evaluate(script=>JSON.parse(localStorage.getItem('stickstory-projects-v1'))
    .find(project=>project.batch?.script===script)?.batch?.plans[0]?.scenes[0],script);
  assert.deepEqual(chosen.shots,candidate.scenes[0].shots);

  let voiced='unavailable';
  if(process.env.CSV_QA_ALEX==='success'){
    const button=page.getByRole('button',{name:'Gerar Alex sincronizado por cena',exact:true});
    await button.click();
    try {
      await page.getByText('Narração Alex gerada neste aparelho e adicionada ao vídeo.',{exact:true}).waitFor({timeout:150000});
      voiced='alex';
    }catch(error){
      voiced='error';
      console.log(await page.getByRole('region',{name:'Configurações de voz local'}).getByRole('status').allTextContents());
      const cancel=page.getByRole('button',{name:'Cancelar geração no navegador',exact:true});
      if(await cancel.count())await cancel.click();
    }
  }
  await writeFile(out+'/voz.json',JSON.stringify({voice:voiced}));
  const downloadEvent = page.waitForEvent('download', {timeout:90000});
  await page.getByRole('button',{name:'Baixar vídeo completo',exact:true}).click();
  const download = await downloadEvent;
  const extension = download.suggestedFilename().split('.').at(-1);
  assert.ok(['webm','mp4'].includes(extension));
  await download.saveAs(out + '/exportado.' + extension);
  assert.ok((await stat(out + '/exportado.' + extension)).size > 3000);
  const provider = JSON.parse(await readFile(out + '/provider.json', 'utf8'));
  assert.deepEqual(provider,{real:true,calls:[
    {stage:'direction',imageCount:0,status:200},{stage:'review',imageCount:shots.length,status:200},
  ]});
  console.log('MP4 do cliente gerado com narrativa visual, quadros revisados e um crédito de teste.');
} finally {
  await browser.close();
}
