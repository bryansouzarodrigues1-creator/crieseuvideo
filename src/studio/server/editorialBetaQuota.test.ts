import {describe,it,expect,vi} from 'vitest';
import {editorialBetaEligible,runEditorialBeta,EDITORIAL_BETA_DAILY_ATTEMPTS,type EditorialBetaStore} from './editorialBetaQuota';
const day=new Date('2026-12-03T14:00:00Z');
function store(){
 const rows=new Map<string,{token:string,kind:string}>();
 const api:EditorialBetaStore={
  async claim(id,token,kind){if(rows.has(id))return 'exists';rows.set(id,{token,kind});return 'claimed';},
  async release(id,token){const row=rows.get(id);if(row?.kind==='editorial_beta_reserved'&&row.token===token)rows.delete(id);},
  async finish(id,token){const row=rows.get(id);if(row?.kind==='editorial_beta_reserved'&&row.token===token)row.kind='editorial_beta_used';}
 };
 return {api,rows};
}
const ok=()=>Response.json({plan:{},source:'gemini'});
describe('private editorial beta budget',()=>{
 it('is disabled by default and allows only exact invited user ids',()=>{
  expect(editorialBetaEligible('user','true',' other, user ')).toBe(true);
  expect(editorialBetaEligible('user','true','user2')).toBe(false);
  expect(editorialBetaEligible('user',undefined,'user')).toBe(false);
  expect(editorialBetaEligible('user','true',undefined)).toBe(false);
 });
 it('permits only one simultaneous attempt and one successful direction across instances',async()=>{
  const {api}=store(),generate=vi.fn(async()=>ok());
  const result=await Promise.all([runEditorialBeta(api,'u1',day,generate),runEditorialBeta(api,'u1',day,generate)]);
  expect(result.map(r=>r.status).sort()).toEqual([200,429]);expect(generate).toHaveBeenCalledTimes(1);
  expect((await runEditorialBeta(api,'u1',new Date('2026-12-04'),generate)).status).toBe(429);
  expect(generate).toHaveBeenCalledTimes(1);
 });
 it('releases an account after an explicit error but counts provider attempts against a global limit',async()=>{
  const {api,rows}=store(),fail=vi.fn(async()=>Response.json({error:'unavailable'},{status:503}));
  for(let i=0;i<EDITORIAL_BETA_DAILY_ATTEMPTS;i++)expect((await runEditorialBeta(api,'u1',day,fail)).status).toBe(503);
  expect(rows.has('editorial-beta:user:u1')).toBe(false);
  expect((await runEditorialBeta(api,'u2',day,fail)).status).toBe(429);
  expect(fail).toHaveBeenCalledTimes(EDITORIAL_BETA_DAILY_ATTEMPTS);
  expect((await runEditorialBeta(api,'u2',new Date('2026-12-04'),async()=>ok())).status).toBe(200);
 });
 it('fails closed if quota storage is unavailable',async()=>{
  const {api}=store();api.claim=async()=> 'unavailable';
  const generate=vi.fn(async()=>ok());expect((await runEditorialBeta(api,'u1',day,generate)).status).toBe(503);
  expect(generate).not.toHaveBeenCalled();
 });
 it('retains the account lock for an uncertain failure, no duplicate provider call',async()=>{
  const {api}=store(),generate=vi.fn(async()=>{throw Error('transport');});
  expect((await runEditorialBeta(api,'u1',day,generate)).status).toBe(503);
  expect((await runEditorialBeta(api,'u1',day,generate)).status).toBe(429);
  expect(generate).toHaveBeenCalledTimes(1);
 });
});
