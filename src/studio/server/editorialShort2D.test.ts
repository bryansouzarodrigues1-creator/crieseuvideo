import {describe,it,expect,vi} from 'vitest';
import {compileShort2D,isShort2DScript,importShort2DJson} from '../explainer/editorialShort2D';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../explainer/editorialBatch';
import {directEditorialPlan} from './editorialDirector';
import type {askGeminiForEditorial} from './ai';
import {sceneActionTime} from '../explainer/plan';
const script='Você trabalha para ganhar dinheiro. Parte vai para despesas. Quando investe, seu dinheiro pode crescer. O importante é começar com planejamento.';
const obj=(asset:string,at=0)=>({asset,at,tone:'accent',motion:'grow'});
const raw={title:'Dinheiro',styleResolved:'finance',theme:'midnight',scenes:[
 {text:'Você trabalha para ganhar dinheiro.',layout:'flow',objects:[obj('person'),obj('coin',1.5)]},
 {text:'Parte vai para despesas.',layout:'compare',objects:[obj('coin'),obj('house',1.3)]},
 {text:'Quando investe, seu dinheiro pode crescer.',layout:'flow',objects:[obj('coin'),obj('chart',2)]},
 {text:'O importante é começar com planejamento.',layout:'hero',objects:[obj('clock')]}
]};
const answer=(value:unknown)=>({text:JSON.stringify(value),problem:'invalid_response' as const,model:'gemini-3.6-flash',thinkingLevel:'high' as const});
describe('launch Motion 2D',()=>{
 it('one call, four different compositions, literal script and reusable shapes',async()=>{
  const b=startEditorialBatch(script,'2d','9:16',{style:'finance'},true);
  expect(b.parts).toEqual([script]);expect(batchContinuity(b).sceneMode).toBe('short2d');
  const provider=vi.fn(async(_prompt:string,_profile?:Parameters<typeof askGeminiForEditorial>[1])=>answer(raw));
  const res=await directEditorialPlan({mode:'creative',direction:b.direction,continuity:batchContinuity(b)},script,'9:16',false,provider);
  expect(res.status).toBe(200);expect(provider).toHaveBeenCalledTimes(1);expect(provider.mock.calls[0]?.[1]).toBe('short2d');
  const data=await res.json();const p=batchPlan(acceptEditorialBlock(b,data.plan));
  expect(p.engine).toBe('2d');expect(p.scenes.map(s=>s.text).join(' ')).toBe(script);
  expect(p.scenes).toHaveLength(4);expect(p.scenes.every(s=>s.actionDuration===4&&s.drawing?.length)).toBe(true);
  expect(sceneActionTime(p.scenes[0]!,3,6).local).toBe(2);
  expect(p.scenes[0]!.drawing!.some(s=>s.type==='arrow')).toBe(true);
 });
 it('rejects made-up assets, contaminated narration and duplicated compositions',()=>{
  expect(()=>compileShort2D({...raw,scenes:[{...raw.scenes[0],objects:[obj('unavailable'),obj('coin',1)]},...raw.scenes.slice(1)]},script,'9:16',{})).toThrow();
  expect(()=>compileShort2D(raw,script+' Não invente.', '9:16',{})).toThrow();
  expect(()=>compileShort2D({...raw,scenes:[raw.scenes[0],{...raw.scenes[0],text:raw.scenes[1]!.text},...raw.scenes.slice(2)]},script,'9:16',{})).toThrow();
  expect(isShort2DScript('palavra '.repeat(61))).toBe(false);
 });
 it('no retries, no silent fallback, and original modes retained',async()=>{
  const provider=vi.fn(async()=>({...answer({}),text:null,problem:'service_unavailable' as const}));
  const r=await directEditorialPlan({continuity:{sceneMode:'short2d'}},script,'9:16',false,provider);
  expect(r.status).toBe(503);expect(provider).toHaveBeenCalledTimes(1);expect((await r.json()).plan).toBeUndefined();
  expect(startEditorialBatch(script,'2d','9:16',{},false).sceneMode).toBeUndefined();
  expect(startEditorialBatch(script,'2.5d','9:16',{},true).sceneMode).toBe('single');
 });
});

it('sends bounded High request with no retry and leaves standard profile intact',async()=>{
 const {askGeminiForEditorial}=await import('./ai');
 vi.stubEnv('GEMINI_API_KEY','test-only-key');
 const fetchMock=vi.fn(async(_url:unknown,_init?:RequestInit)=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{}'}]}}]}),{status:200,headers:{'Content-Type':'application/json'}}));
 vi.stubGlobal('fetch',fetchMock);
 try{
  await askGeminiForEditorial('short','short2d');
  await askGeminiForEditorial('standard');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const config=(i:number)=>JSON.parse(String(fetchMock.mock.calls[i]![1]!.body)).generationConfig;
  expect(config(0)).toMatchObject({maxOutputTokens:12288,thinkingConfig:{thinkingLevel:'high'}});
  expect(config(1)).toMatchObject({maxOutputTokens:32768,thinkingConfig:{thinkingLevel:'high'}});
 }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();}
});

it('uses vertical flow composition, keeps first asset visible, and retains hidden future action',()=>{
 const p=compileShort2D(raw,script,'9:16',{});
 const q=compileShort2D(raw,script,'16:9',{});
 const first=p.scenes[0]!.drawing!,wide=q.scenes[0]!.drawing!;
 expect(p.scenes[0]!.motion2d).toBe(true);
 expect(first[0]!.x).toBeCloseTo(first[2]!.x);
 expect(first[0]!.y).toBeLessThan(first[2]!.y);
 expect(first[1]!.rot).toBe(90);
 expect(wide[1]!.rot).toBe(0);
 expect(first[0]!.motion![0]!.opacity).toBe(1);
 expect(first[2]!.motion![0]!.opacity).toBe(0);
});

it('imports external JSON without invoking a provider, including fenced JSON, with exact narration',()=>{
 const fixture=JSON.stringify(raw);
 const a=importShort2DJson(fixture,script,'9:16',{});
 const b=importShort2DJson('\x60\x60\x60json\n'+fixture+'\n\x60\x60\x60',script,'9:16',{});
 expect(a).toEqual(b);
 expect(a.scenes.map(s=>s.text).join(' ')).toBe(script);
 expect(()=>importShort2DJson('not JSON',script,'9:16',{})).toThrow();
 expect(()=>importShort2DJson(fixture,script+' Alterado.', '9:16',{})).toThrow();
 expect(()=>importShort2DJson(' '.repeat(24001),script,'9:16',{})).toThrow();
});

it('allows the director to select distinct concrete environments and staged layouts',()=>{
 const directed={...raw,scenes:raw.scenes.map((s,i)=>({...s,environment:['office','home','abstract','home'][i],layout:i===0?'stage':s.layout}))};
 const p=compileShort2D(directed,script,'9:16',{});
 expect(p.scenes[0]!.backdrop!.elements.length).toBeGreaterThan(5);
 expect(p.scenes[1]!.backdrop).not.toEqual(p.scenes[0]!.backdrop);
 expect(p.scenes[2]!.backdrop!.elements.length).toBe(1);
 expect(p.scenes[0]!.drawing!.map(s=>s.type)).toEqual(['person','coin']);
 expect(()=>compileShort2D({...directed,scenes:[{...directed.scenes[0],environment:'imaginary'},...directed.scenes.slice(1)]},script,'9:16',{})).toThrow();
 expect(p.scenes.map(s=>s.text).join(' ')).toBe(script);
});

it('compiles concrete money assets and a director-selected transfer with a moving money object',()=>{
 const directed={...raw,scenes:[raw.scenes[0],{...raw.scenes[1],layout:'transfer',objects:[obj('wallet'),obj('bill',.8),obj('banknote',1.6)]},...raw.scenes.slice(2)]};
 const p=compileShort2D(directed,script,'9:16',{});
 const [from,to,money]=p.scenes[1]!.drawing!;
 expect([from!.type,to!.type,money!.type]).toEqual(['wallet','bill','banknote']);
 expect(money!.motion![0]!.opacity).toBe(0);
 expect(money!.motion!.some(k=>k.dx<0&&k.opacity===1)).toBe(true);
 expect(money!.motion!.some(k=>k.dx>0&&k.opacity===1)).toBe(true);
 expect(money!.motion!.at(-1)!.opacity).toBe(0);
 expect(p.scenes.map(s=>s.text).join(' ')).toBe(script);
 expect(()=>compileShort2D({...directed,scenes:[raw.scenes[0],{...directed.scenes[1],objects:[obj('wallet'),obj('bill',.8),obj('house',1.6)]},...raw.scenes.slice(2)]},script,'9:16',{})).toThrow();
});
