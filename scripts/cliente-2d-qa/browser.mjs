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

  const responsePromise = page.waitForResponse((response) => (
    new URL(response.url()).pathname === '/api/ai/explainer-plan' && response.request().method() === 'POST'
  ), {timeout:150000});
  const direction = page.locator('.explainer-generate');
  assert.equal(await direction.count(), 1);
  await direction.click();
  const response = await responsePromise;
  const sent = response.request().postDataJSON();
  assert.equal(sent.script, script);
  assert.equal(sent.engine, '2d');
  assert.equal(sent.direction.style, 'auto');
  assert.equal(sent.direction.brief, '');
  assert.equal(sent.commercial.scene, 1);

  const result = await response.json();
  await writeFile(out + '/direcao.json', JSON.stringify({
    status: response.status(), source: result.source, model: result.model,
    problem: result.code, error: result.error, usage: result.usage, plan: result.plan,
  }, null, 2));
  if (!response.ok()) throw Error('App retornou ' + response.status() + ' ' + (result.error ?? 'erro na direção.'));
  assert.equal(result.source, 'gemini');
  assert.equal(result.plan.scenes.length, 1);
  assert.equal(result.plan.scenes[0].text, script);


  assert.ok(result.plan.scenes[0].cameraCuts?.length >= 2);
  const baseline = JSON.parse(await readFile('scripts/cliente-2d-qa/baseline.json', 'utf8'));
  const quality = await page.evaluate(async ({plan, baseline}) => {
    const {inspectEditorialFrames} = await import('/src/studio/explainer/editorialReview.ts');
    return {baseline:inspectEditorialFrames(baseline), revised:inspectEditorialFrames(plan)};
  }, {plan:result.plan, baseline});
  await writeFile(out + '/quality.json', JSON.stringify(quality, null, 2));
  console.log(JSON.stringify(quality));
  assert.deepEqual(quality.revised.issues, []);

  await page.getByRole('button', {name:'Aprovar cena 1',exact:true}).click();
  await page.getByText('2 vídeos disponíveis de teste').waitFor();
  const downloadEvent = page.waitForEvent('download', {timeout:90000});
  await page.getByRole('button', {name:'Baixar vídeo completo',exact:true}).click();
  const download = await downloadEvent;
  const extension = download.suggestedFilename().split('.').at(-1);
  assert.ok(['webm','mp4'].includes(extension));
  await download.saveAs(out + '/exportado.' + extension);
  assert.ok((await stat(out + '/exportado.' + extension)).size > 3000);
  const provider = JSON.parse(await readFile(out + '/provider.json', 'utf8'));
  assert.deepEqual(provider, {real:true,calls:1,status:200});
  console.log('Video downloaded from /estudio with automatic art direction and one real Gemini call.');
} finally {
  await browser.close();
}
