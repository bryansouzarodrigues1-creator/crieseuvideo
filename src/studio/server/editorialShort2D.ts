import {compileShort2D,isShort2DScript,short2DPrompt} from '@/studio/explainer/editorialShort2D';
import {askGeminiForEditorial,parseJson} from './ai';
import {motionAudit} from '@/studio/explainer/motionAudit';
export async function directShortEditorial2D(script:string,aspect:'9:16'|'16:9',direction:unknown,provider:typeof askGeminiForEditorial=askGeminiForEditorial){
 if(!isShort2DScript(script))return Response.json({error:'2D rápido: use até 60 palavras e 450 caracteres.'},{status:400});
 const answer=await provider(short2DPrompt(script,aspect,direction),'short2d');
 if(!answer.text)return Response.json({error:'Gemini High indisponível ('+answer.problem+'). Roteiro preservado; nenhuma nova chamada ou fallback foi acionado.',code:answer.problem,provider:'gemini',model:answer.model,thinkingLevel:answer.thinkingLevel,usage:answer.usage},{status:503});
 const raw=parseJson(answer.text);
 if(raw?.unsupported===true)return Response.json({error:'Este roteiro precisa de objetos fora do catálogo 2D rápido. Escolha o modo autoral para uma nova tentativa manual.',code:'unsupported_short_2d'},{status:422});
 try{
  const plan=compileShort2D(raw,script,aspect,direction);
  return Response.json({plan,source:'gemini',model:answer.model,thinkingLevel:answer.thinkingLevel,usage:answer.usage,motionAudit:motionAudit(plan)});
 }catch{return Response.json({error:'Gemini devolveu uma direção 2D inválida. Roteiro preservado; nenhuma substituição automática.',code:'invalid_short_2d'},{status:502});}
}
