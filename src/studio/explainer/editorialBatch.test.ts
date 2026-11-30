import {describe,it,expect} from 'vitest';
import {splitEditorialScript,startEditorialBatch,acceptEditorialBlock,batchPlan,batchMatches,batchContinuity,MAX_BLOCK_CHARS,MAX_BLOCK_WORDS} from './editorialBatch';
import type {ExplainerPlan} from './plan';
const source='A geleira desce lentamente pela montanha e transforma o terreno durante muitos anos. O gelo carrega fragmentos de rocha enquanto passa pelo vale e modifica a paisagem. No final, o vale apresenta uma forma diferente da original.';
const make=(text:string):ExplainerPlan=>({title:'Geleira',aspect:'9:16',engine:'2.5d',styleResolved:'documentary',styleSummary:'Natureza',scenes:[{text,visual:'custom',palette:'teal',mood:'neutral',composition:'authored'}]});
describe('resumable editorial blocks',()=>{
 it('preserves every word, punctuation and order within bounded blocks',()=>{
  const parts=splitEditorialScript(source);expect(parts.length).toBeGreaterThan(1);
  expect(parts.join(' ')).toBe(source);
  expect(parts.every(p=>p.length<=MAX_BLOCK_CHARS&&p.length>=4&&p.split(' ').length<=MAX_BLOCK_WORDS)).toBe(true);
 });
 it('appends accepted parts, preserves style and supports checkpoint resume',()=>{
  let b=startEditorialBatch(source,'2.5d','9:16',{style:'auto',brief:'Documentário'});
  b=acceptEditorialBlock(b,make(b.parts[0]));
  const saved=JSON.parse(JSON.stringify(b));
  expect(batchMatches(saved,source,'2.5d','9:16',{style:'auto',brief:'Documentário'})).toBe(true);
  expect(batchContinuity(saved).style).toBe('documentary');
  expect(batchContinuity(saved).index).toBe(2);
  expect(()=>acceptEditorialBlock(saved,{...make(b.parts[1]),styleResolved:'advertising'})).toThrow(/estilo/);
  expect(()=>acceptEditorialBlock(saved,make('Texto errado'))).toThrow(/inválido/);
  expect(saved.plans).toHaveLength(1);
  while(b.plans.length<b.parts.length)b=acceptEditorialBlock(b,make(b.parts[b.plans.length]));
  expect(batchPlan(b).scenes.map(s=>s.text).join(' ')).toBe(source);
  expect(batchPlan(b).styleResolved).toBe('documentary');
 });
 it('rejects invalid script and mismatched configuration',()=>{
  expect(()=>splitEditorialScript('')).toThrow();
  expect(()=>splitEditorialScript('a'.repeat(1501))).toThrow();
  const b=startEditorialBatch(source,'2.5d','9:16',{style:'auto'});
  expect(batchMatches(b,source,'2d','9:16',{style:'auto'})).toBe(false);
  expect(()=>acceptEditorialBlock(b,{...make(b.parts[0]),engine:'2d'})).toThrow();
 });
});

describe('single-scene 2.5D generation',()=>{
 it('splits at natural sentence boundaries and preserves old saved batches',()=>{
  const text='Uma geleira se move lentamente pela montanha. Ao longo do tempo, o gelo esculpe o vale.';
  const b=startEditorialBatch(text,'2.5d','9:16',{style:'documentary'});
  expect(b.parts).toHaveLength(2);expect(b.parts.join(' ')).toBe(text);
  expect(batchContinuity(b).sceneMode).toBe('single');
  const invalid={...make(b.parts[0]),scenes:[{...make(b.parts[0]).scenes[0],text:'Uma geleira'},{...make(b.parts[0]).scenes[0],text:'se move lentamente pela montanha.'}]};
  expect(()=>acceptEditorialBlock(b,invalid)).toThrow(/exatamente uma cena/);
  const legacy={...b,sceneMode:undefined,parts:[b.parts[0],b.parts[1]]};
  expect(acceptEditorialBlock(legacy,invalid).plans).toHaveLength(1);
  const checkpoint=acceptEditorialBlock(b,make(b.parts[0]));
  expect(()=>acceptEditorialBlock(checkpoint,{...make(b.parts[1]),styleResolved:undefined})).toThrow(/estilo/);
  expect(checkpoint.plans).toHaveLength(1);
  expect(batchPlan(acceptEditorialBlock(checkpoint,make(b.parts[1]))).scenes.map(s=>s.text).join(' ')).toBe(text);
 });
 it('keeps 2D blocks unchanged',()=>{
  const b=startEditorialBatch(source,'2d','9:16',{style:'auto'});
  expect(b.parts).toEqual(splitEditorialScript(source));expect(b.sceneMode).toBeUndefined();
 });
});
