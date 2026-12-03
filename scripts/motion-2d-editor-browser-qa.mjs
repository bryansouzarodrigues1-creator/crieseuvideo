/**
 * Browser acceptance, no live credentials or model API.
 * A fake session exists only in the isolated Playwright context.
 * The production route and UI render the engineering fixture and real local Alex.
 */
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:4198';
const out='tmp/motion-2d-editor-qa';
await mkdir(out,{recursive:true});
const {script,plan,source}=JSON.parse(await readFile('tmp/editorial-short-2d-offline/plan.json','utf8'));
assert.equal(source,'engineering_fixture');
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[],requests=[],blocked=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,acceptDownloads:true});
 const user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'browser-qa@example.invalid',app_metadata:{provider:'google'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
 const exp=Math.floor(Date.now()/1000)+3600;
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:user.id,aud:'authenticated',role:'authenticated',exp})+'.test-only-signature';
 const session={access_token:token,refresh_token:'qa-only',token_type:'bearer',expires_in:3600,expires_at:exp,user};
 let attempts=0;
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin==='https://qa-studio.invalid'){
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
     if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(url.pathname==='/auth/v1/user')return route.fulfill({json:user,headers});
     if(url.pathname==='/auth/v1/token')return route.fulfill({json:session,headers});
     return route.fulfill({status:200,json:[],headers});
   }
   if(url.origin!==base&&!['data:','blob:'].includes(url.protocol)){blocked.push(url.origin);return route.abort();}
   if(url.pathname==='/api/ai/explainer-plan'){
     attempts++;const body=route.request().postDataJSON();
     assert.equal(route.request().headers()['authorization'],'Bearer '+token);
     assert.equal(body.script,script);assert.equal(body.engine,'2d');assert.equal(body.aspect,'9:16');
     assert.equal(body.continuity.sceneMode,'short2d');
     requests.push({attempt:attempts,script:body.script,mode:body.continuity.sceneMode,simulated:true});
     if(attempts===1)return route.fulfill({status:503,json:{error:'Gemini High indisponível (service_unavailable). Roteiro preservado; nenhuma nova chamada ou fallback foi acionado.'}});
     assert.equal(attempts,2,'Unexpected generation or retry');
     return route.fulfill({status:200,json:{plan,source:'gemini',model:'mock-test-only',thinkingLevel:'high'}});
   }
   if(url.pathname==='/api/ai/feedback')return route.fulfill({json:{}});
   if(url.pathname.startsWith('/api/ai/'))throw Error('Unexpected AI request '+url.pathname);
   return route.continue();
 });
 const guest=await context.newPage();
 await guest.goto(base+'/estudio',{waitUntil:'domcontentloaded',timeout:60000});
 await guest.getByRole('button',{name:'Entrar com Google',exact:true}).waitFor({timeout:60000});
 await guest.screenshot({path:out+'/01-guest-login.png'});
 await guest.close();
 await context.addInitScript(({session})=>{
   if(location.origin==='http://127.0.0.1:4198')localStorage.setItem('sb-qa-studio-auth-token',JSON.stringify(session));
 },{session});
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.goto(base+'/estudio',{waitUntil:'domcontentloaded',timeout:60000});
 const field=page.locator('#ex-script');
 await field.waitFor({timeout:60000});
 await field.fill(script);
 await page.getByRole('button',{name:'2D rápido',exact:true}).click();
 const generate=page.getByRole('button',{name:'Criar animação',exact:true});
 await generate.click();
 await page.getByText(/Gemini High indisponível/).waitFor({timeout:30000});
 assert.equal(await field.inputValue(),script);
 assert.equal(attempts,1);
 assert.equal(await page.locator('.explainer-scenes input[aria-label^="Texto da cena"]').count(),0);
 await page.screenshot({path:out+'/02-api-error-preserves-script.png'});
 await generate.click();
 await page.getByText(/Gemini High dirigiu/).waitFor({timeout:60000});
 assert.equal(attempts,2);
 assert.equal(await page.locator('.explainer-scenes input[aria-label^="Texto da cena"]').count(),plan.scenes.length);
 const canvas=page.locator('.explainer-canvas-wrap canvas');
 await canvas.waitFor({state:'visible'});
 await page.getByRole('slider',{name:'Linha do tempo',exact:true}).focus();
 await page.getByRole('slider',{name:'Linha do tempo',exact:true}).press('Home');
 await page.screenshot({path:out+'/03-preview.png'});
 await page.getByRole('button',{name:'Gerar Alex sincronizado por cena',exact:true}).click();
 await page.getByText(/Alex sincronizado com as durações reais de cada cena/).waitFor({timeout:620000});
 const timeline=await page.getByRole('slider',{name:'Linha do tempo',exact:true}).getAttribute('max');
 const duration=Number(timeline);assert.ok(duration>3&&duration<60,'Invalid narrated timeline');
 await page.screenshot({path:out+'/04-voice-ready.png'});
 const downloadEvent=page.waitForEvent('download',{timeout:240000});
 await page.getByRole('button',{name:'Baixar vídeo',exact:true}).click();
 const download=await downloadEvent;
 const ext=download.suggestedFilename().split('.').at(-1);
 assert.ok(['mp4','webm'].includes(ext));
 const target=out+'/editor-download.'+ext;
 await download.saveAs(target);
 const bytes=await readFile(target);
 assert.ok(bytes.length>10000);
 if(ext==='mp4')assert.equal(bytes.toString('ascii',4,8),'ftyp');
 else assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3');
 await page.getByText(/exportado com .*com narração/).waitFor({timeout:30000});
 assert.equal(attempts,2);
 assert.deepEqual(errors,[]);
 await writeFile(out+'/report.json',JSON.stringify({passed:true,route:'/estudio',auth:'isolated simulated session, no Google OAuth',provider:'simulated 503 then explicit retry with engineering fixture, no real model calls',requests,blockedExternalOrigins:[...new Set(blocked)],sceneCount:plan.scenes.length,voice:'real Alex generated by actual editor button',timelineSeconds:duration,expectedDuration:duration+.35,download:{extension:ext,bytes:bytes.length},viewport:'390x844 touch-emulated Chromium, not physical Android',errors},null,2));
 console.log('PASS: real editor preserved script after 503, explicit retry, real local Alex and actual video download');
}finally{await browser.close();}
