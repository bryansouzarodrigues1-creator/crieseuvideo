import {describe,it,expect,vi} from 'vitest';
import {compileShort2D,isShort2DScript} from '../explainer/editorialShort2D';
import {startEditorialBatch,batchContinuity,acceptEditorialBlock,batchPlan} from '../explainer/editorialBatch';
import {directEditorialPlan} from './editorialDirector';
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
  const provider=vi.fn(async()=>answer(raw));
  const res=await directEditorialPlan({mode:'creative',direction:b.direction,continuity:batchContinuity(b)},script,'9:16',false,provider);
  expect(res.status).toBe(200);expect(provider).toHaveBeenCalledTimes(1);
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
