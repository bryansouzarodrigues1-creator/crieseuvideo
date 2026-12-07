import {describe,it,expect} from 'vitest';
import {startReviewedEditorialBatch,acceptEditorialBlock,approveEditorialBlock,retryEditorialBlock,pendingBlock,canExportEditorialBatch,batchPlan,approvedBlocks,type EditorialBatch} from './editorialBatch';
import type {ExplainerPlan} from './plan';

const script='O mecânico examina o pneu furado. Depois ele instala a roda nova.';
const create=():EditorialBatch=>startReviewedEditorialBatch(script,'2.5d','9:16',{});
const plan=(text:string):ExplainerPlan=>({title:'Oficina',engine:'2.5d',aspect:'9:16',styleResolved:'documentary',scenes:[{text,visual:'custom',mood:'neutral',palette:'teal',composition:'authored'}]});

describe('explicit editorial approval',()=>{
 it('creates one-scene review checkpoints in both 2D and 2.5D',()=>{
  for(const engine of ['2d','2.5d'] as const){
   const batch=startReviewedEditorialBatch(script,engine,'9:16',{});
   expect(batch.sceneMode).toBe('single');expect(batch.parts).toHaveLength(2);
   expect(batch.parts.join(' ')).toBe(script);expect(batch.reviewRequired).toBe(true);
  }
 });
 it('requires human approval before generating the next scene',()=>{
  const batch=create();const first=acceptEditorialBlock(batch,plan(batch.parts[0]));
  expect(pendingBlock(first)).toBe(true);
  expect(()=>acceptEditorialBlock(first,plan(batch.parts[1]))).toThrow(/Aprove/);
  const approved=approveEditorialBlock(first);
  expect(approvedBlocks(approved)).toBe(1);
  expect(acceptEditorialBlock(approved,plan(batch.parts[1])).plans).toHaveLength(2);
 });
 it('blocks complete export until all scenes are approved',()=>{
  let batch=create();expect(canExportEditorialBatch(batch)).toBe(false);
  batch=approveEditorialBlock(acceptEditorialBlock(batch,plan(batch.parts[0])));
  expect(canExportEditorialBatch(batch)).toBe(false);
  batch=acceptEditorialBlock(batch,plan(batch.parts[1]));
  expect(canExportEditorialBatch(batch)).toBe(false);
  batch=approveEditorialBlock(batch);
  expect(canExportEditorialBatch(batch)).toBe(true);
  expect(batchPlan(batch).scenes.map(s=>s.text).join(' ')).toBe(script);
 });
 it('replaces only the unapproved scene and keeps approved data unchanged',()=>{
  const batch=create();const first=plan(batch.parts[0]);
  const approved=approveEditorialBlock(acceptEditorialBlock(batch,first));
  expect(()=>retryEditorialBlock(approved)).toThrow(/aprovada/);
  const pending=acceptEditorialBlock(approved,plan(batch.parts[1]));
  const retry=retryEditorialBlock(pending);
  expect(retry.plans).toEqual([first]);expect(retry.approvedCount).toBe(1);
  expect(pending.plans).toHaveLength(2);
  expect(acceptEditorialBlock(retry,plan(batch.parts[1])).plans[0]).toBe(first);
 });
 it('persists approvals without approving old checkpoints automatically',()=>{
  const batch=create();const approved=approveEditorialBlock(acceptEditorialBlock(batch,plan(batch.parts[0])));
  expect(approvedBlocks(JSON.parse(JSON.stringify(approved)))).toBe(1);
  expect(approvedBlocks({...approved,approvedCount:undefined})).toBe(0);
  expect(approvedBlocks({...approved,approvedCount:NaN})).toBe(0);
 });
});