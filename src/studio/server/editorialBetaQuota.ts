/** Private beta: durable unique reservations using the existing service-only
 * studio_ai_state table. No schema change, no dependence on process lifetime.
 * One successful direction per invited account; five provider attempts per UTC
 * day across the beta. Attempts are never refunded to the global budget.
 */
export const EDITORIAL_BETA_DAILY_ATTEMPTS=5;
export function editorialBetaEligible(userId:string,enabled:string|undefined,ids:string|undefined){
 return enabled==='true'&&!!ids?.split(',').map(x=>x.trim()).filter(Boolean).includes(userId);
}
type Claim='claimed'|'exists'|'unavailable';
type Kind='editorial_beta_reserved'|'editorial_beta_attempt';
export type EditorialBetaStore={
 claim:(id:string,token:string,kind:Kind)=>Promise<Claim>;
 release:(id:string,token:string)=>Promise<void>;
 finish:(id:string,token:string)=>Promise<void>;
};
const unavailable=()=>Response.json({error:'Não foi possível verificar a cota da homologação. Nenhuma nova tentativa automática foi iniciada.'},{status:503});
export async function runEditorialBeta(store:EditorialBetaStore,userId:string,now:Date,generate:()=>Promise<Response>):Promise<Response>{
 const account='editorial-beta:user:'+userId;
 const token=crypto.randomUUID();
 const day=now.toISOString().slice(0,10);
 try{
  const reserved=await store.claim(account,token,'editorial_beta_reserved');
  if(reserved==='exists')return Response.json({error:'Seu vídeo de teste já foi reservado ou gerado. Se houve uma falha inesperada, solicite suporte.'},{status:429});
  if(reserved!=='claimed')return unavailable();
  let slot=false;
  for(let i=1;i<=EDITORIAL_BETA_DAILY_ATTEMPTS;i++){
   const r=await store.claim('editorial-beta:attempt:'+day+':'+i,token,'editorial_beta_attempt');
   if(r==='claimed'){slot=true;break;}
   if(r==='unavailable'){await store.release(account,token);return unavailable();}
  }
  if(!slot){
   await store.release(account,token);
   return Response.json({error:'Limite diário da homologação atingido. Nenhuma chamada ao Gemini foi feita.'},{status:429});
  }
  // From here an attempt is spent, even on provider errors. A thrown error
  // may hide a successful generation, so retain the account lock for support.
  const response=await generate();
  if(!response.ok){
   try{await store.release(account,token);}catch{/* fail closed for retry */}
   return response;
  }
  try{await store.finish(account,token);}catch{/* reservation remains locked */}
  return response;
 }catch{return unavailable();}
}
