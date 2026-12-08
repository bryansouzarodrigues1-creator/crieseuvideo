import type {ExplainerPlan} from './plan';
import {isShort2DScript} from './editorialShort2D';
import {actorContinuity} from './editorialActor';
import {allEditorialShots} from './editorialStoryboard';
import {normalizeDirection,type EditorialDirection} from './editorialDirection';

export const MAX_BLOCK_WORDS=32;
export const MAX_BLOCK_CHARS=260;
export const MAX_SCRIPT_CHARS=1500;
const normalized=(s:string)=>s.trim().replace(/\s+/g,' ');
export function splitEditorialScript(script:string,singleScene=false):string[]{
 const maxWords=singleScene?18:MAX_BLOCK_WORDS,maxChars=singleScene?180:MAX_BLOCK_CHARS;
 const clean=normalized(script);
 if(clean.length<4||clean.length>MAX_SCRIPT_CHARS)throw Error('Use de 4 a 1500 caracteres no roteiro.');
 const parts:string[]=[];let current:string[]=[];
 const flush=()=>{if(current.length){parts.push(current.join(' '));current=[];}};
 for(const word of clean.split(' ')){
  if(word.length>maxChars)throw Error('Há uma palavra longa demais no roteiro.');
  if(current.length&&(current.length>=maxWords||current.join(' ').length+1+word.length>maxChars))flush();
  current.push(word);
  if(current.length>=(singleScene?4:18)&&/[.!?…]$/.test(word))flush();
 }
 flush();
 if(parts.length>1&&parts[parts.length-1].length<4){
  const tail=parts.pop();const previous=parts.pop();
  if(!tail||!previous)throw Error('Não foi possível dividir o roteiro com segurança.');
  if(previous.length+1+tail.length<=maxChars&&previous.split(' ').length<maxWords)parts.push(previous+' '+tail);
  else{const words=previous.split(' ');const moved=words.pop();if(!moved||!words.length||moved.length+1+tail.length>maxChars)throw Error('Não foi possível dividir o roteiro com segurança.');parts.push(words.join(' '),moved+' '+tail);}
 }
 if(singleScene&&parts.length>40)throw Error('Mais de 40 cenas. Divida o roteiro em dois vídeos.');
 if(parts.some(p=>p.length<4))throw Error('Bloco curto demais. Ajuste o roteiro.');
 return parts;
}
export type PendingEditorialArtwork={plan:ExplainerPlan;seal:string};
export type EditorialBatch={billingId?:string; artwork?:PendingEditorialArtwork;reviewRequired?:boolean;approvedCount?:number;script:string;parts:string[];engine:'2d'|'2.5d';aspect:'9:16'|'16:9';direction:EditorialDirection;plans:ExplainerPlan[];sceneMode?:'single'|'short2d'};
export function startEditorialBatch(script:string,engine:EditorialBatch['engine'],aspect:EditorialBatch['aspect'],direction:unknown,short2d=false):EditorialBatch{
 if(engine==='2d'&&short2d&&isShort2DScript(script))return {script:normalized(script),parts:[normalized(script)],engine,aspect,direction:normalizeDirection(direction),plans:[],sceneMode:'short2d'};
 return {script:normalized(script),parts:splitEditorialScript(script,engine==='2.5d'),engine,aspect,direction:normalizeDirection(direction),plans:[],...(engine==='2.5d'?{sceneMode:'single' as const}:{})};
}
export function startReviewedEditorialBatch(script:string,engine:EditorialBatch['engine'],aspect:EditorialBatch['aspect'],direction:unknown,short2d=false):EditorialBatch{
 const batch=startEditorialBatch(script,engine,aspect,direction,short2d);
 if(batch.sceneMode==='short2d')return {...batch,reviewRequired:true,approvedCount:0};
 return {...batch,parts:splitEditorialScript(script,true),sceneMode:'single',reviewRequired:true,approvedCount:0};
}
export function batchMatches(batch:EditorialBatch,script:string,engine:string,aspect:string,direction:unknown){
 return batch.script===normalized(script)&&batch.engine===engine&&batch.aspect===aspect&&JSON.stringify(batch.direction)===JSON.stringify(normalizeDirection(direction));
}
/** Approval is a user decision, never inferred from a successful AI response. */
export function approvedBlocks(batch:EditorialBatch):number{
 const count=batch.approvedCount;
 return typeof count==='number'&&Number.isInteger(count)&&count>=0?Math.min(count,batch.plans.length):0;
}
export function pendingBlock(batch:EditorialBatch):boolean{
 return approvedBlocks(batch)<batch.plans.length;
}
export function approveEditorialBlock(batch:EditorialBatch):EditorialBatch{
 if(!pendingBlock(batch))throw Error('Não há uma etapa pronta para aprovar.');
 return {...batch,reviewRequired:true,approvedCount:approvedBlocks(batch)+1};
}
export function retryEditorialBlock(batch:EditorialBatch):EditorialBatch{
 if(!pendingBlock(batch))throw Error('Uma etapa aprovada não pode ser substituída por uma nova geração.');
 if(approvedBlocks(batch)!==batch.plans.length-1)throw Error('Revise as etapas anteriores antes de refazer a última.');
 return {...batch,reviewRequired:true,plans:batch.plans.slice(0,-1)};
}
export function canExportEditorialBatch(batch:EditorialBatch):boolean{
 return batch.parts.length>0&&batch.plans.length===batch.parts.length&&approvedBlocks(batch)===batch.parts.length;
}
export function acceptEditorialBlock(batch:EditorialBatch,plan:ExplainerPlan):EditorialBatch{
 if(batch.reviewRequired&&pendingBlock(batch))throw Error('Aprove a etapa atual antes de solicitar a próxima.');
 const expected=batch.parts[batch.plans.length];
 if(!expected||plan.engine!==batch.engine||plan.aspect!==batch.aspect||!plan.scenes.length||normalized(plan.scenes.map(s=>s.text).join(' '))!==expected)throw Error('Bloco inválido: roteiro, formato ou motor divergente.');
 if(batch.sceneMode==='single'&&plan.scenes.length!==1)throw Error('Este bloco precisa conter exatamente uma cena.');
 const previous=batch.plans[0]?.styleResolved;
 if(previous&&(batch.sceneMode==='single'||plan.styleResolved)&&previous!==plan.styleResolved)throw Error('O estilo artístico mudou entre os blocos.');
 const scenes=[...batch.plans.flatMap(p=>p.scenes),...plan.scenes];
 if(scenes.length>40)throw Error('O projeto ultrapassou 40 cenas.');
 const issues=actorContinuity(scenes.flatMap(allEditorialShots).map(s=>s.drawing??[]));
 if(issues.length)throw Error('A identidade dos personagens mudou: '+issues.join('; '));
 return {...batch,plans:[...batch.plans,plan]};
}
export function batchPlan(batch:EditorialBatch):ExplainerPlan{
 const first=batch.plans[0];
 return {title:first?.title??'Novo projeto',aspect:batch.aspect,engine:batch.engine,direction:batch.direction,styleResolved:first?.styleResolved,styleSummary:first?.styleSummary,scenes:batch.plans.flatMap(p=>p.scenes)};
}
export function batchContinuity(batch:EditorialBatch){
 const first=batch.plans[0],last=batch.plans.at(-1)?.scenes.at(-1);
 const actors=new Map<string,unknown>();
 for(const p of batch.plans)for(const s of p.scenes.flatMap(allEditorialShots))for(const shape of s.drawing??[])if(shape.actor)actors.set(shape.actor.id,{id:shape.actor.id,style:shape.actor.style});
 return {sceneMode:batch.sceneMode,index:batch.plans.length+1,total:batch.parts.length,style:first?.styleResolved,summary:first?.styleSummary,previousText:last?.text,previousBackdrop:last?.backdrop?{top:last.backdrop.top,bottom:last.backdrop.bottom}:undefined,actors:[...actors.values()].slice(0,12)};
}
