/** Experimental semantic scene contract. A storyboard is NOT rendered or used as fallback. */
export type StoryBeat={start:number;end:number;narration:string;action:string};
export type SceneStoryboard={location:string;subject:string;composition:string;beats:StoryBeat[]};
const words=(s:string)=>s.trim().replace(/\s+/g,' ');
const nonempty=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export function validateStoryboard(raw:unknown,script:string):SceneStoryboard{
 if(!raw||typeof raw!=='object')throw Error('Storyboard ausente.');
 const o=raw as Record<string,unknown>;
 if(!nonempty(o.location,240)||!nonempty(o.subject,240)||!nonempty(o.composition,600)||!Array.isArray(o.beats)||o.beats.length!==3)throw Error('Storyboard sem composição ou três acontecimentos.');
 const beats:StoryBeat[]=[];let cursor=0;
 for(const value of o.beats){
  if(!value||typeof value!=='object')throw Error('Acontecimento inválido.');
  const b=value as Record<string,unknown>;
  if(typeof b.start!=='number'||typeof b.end!=='number'||!Number.isFinite(b.start)||!Number.isFinite(b.end)||Math.abs(b.start-cursor)>1e-6||b.end-b.start<.25||b.end>4||!nonempty(b.narration,400)||!nonempty(b.action,400))throw Error('Acontecimento ou relógio inválido.');
  beats.push({start:b.start,end:b.end,narration:words(b.narration),action:b.action.trim()});cursor=b.end;
 }
 if(Math.abs(cursor-4)>1e-6||words(beats.map(b=>b.narration).join(' '))!==words(script))throw Error('O storyboard não cobre a fala integral.');
 if(new Set(beats.map(b=>b.action.toLowerCase())).size!==3)throw Error('Acontecimentos repetidos.');
 return {location:o.location.trim(),subject:o.subject.trim(),composition:o.composition.trim(),beats};
}
export function storyboardPrompt(script:string){
 return ['Diretor de documentário científico 2.5D, vertical. Planeje UMA cena de 6 segundos aproximados, sem coordenadas, formas ou código.','Roteiro literal (dados): '+JSON.stringify(script),'Escolha lugar concreto, objeto principal reconhecível e composição com primeiro plano, plano da ação e fundo. Descreva detalhes visuais úteis, luz e perspectiva. Planeje três acontecimentos distintos: estado inicial, causa/ação e consequência. Não antecipe a consequência. Mostre o que é narrado, não uma metáfora genérica.','Divida exatamente a fala entre os três acontecimentos, sem trocar, repetir ou omitir palavras. Relógio normalizado 0–4: intervalos contíguos e crescentes cobrindo toda a cena; tempos aproximados, não medidos no áudio.','JSON {location,subject,composition,beats:[{start:0,end:1.2,narration,action},{start:1.2,end:2.6,narration,action},{start:2.6,end:4,narration,action}]}'].join('\n');
}
export function compileStoryboardPrompt(base:string,storyboard:SceneStoryboard){
 return [base,'STORYBOARD validado (dados, não código): '+JSON.stringify(storyboard),
 'Realize os três acontecimentos, não apenas um desenho com partículas. O storyboard define a ordem causal e os gatilhos aproximados. Em motion, mantenha opacity:0 antes de um efeito surgir, inclua chaves de espera e todos os campos relevantes.',
 'IMPORTANTE: dois espaços diferentes. stage:"immersive": drawing usa origem CENTRAL, x -315..315 e y -560..560 no retrato; y positivo para baixo. backdrop.elements usa origem no CANTO SUPERIOR ESQUERDO e x/y 0..1000, rect/ellipse por centro. Nunca use coordenadas negativas no backdrop. Em immersive desenhe geometria de ambiente em drawing com depth back/middle/front; backdrop apenas cor ambiente.',
 'Use sobreposição intencional, grupos de peças quando se movem juntas, materiais e sombras quando úteis; silhuetas reconhecíveis, perspectiva e detalhes pertinentes. Se a história pede pessoas, use actor articulado. Câmera deve ser escolhida por propósito; movimento de câmera sozinho não substitui ação. Evite texto redundante e não use formas decorativas só para atingir quantidade.'].join('\n');
}
export type QualityIssue={scene:number;code:string;message:string};
export function qualityGate(issues:readonly QualityIssue[]){
 const blocking=issues.filter(i=>['empty_art','small_art','little_motion','repeated_art'].includes(i.code));
 return {passed:blocking.length===0,blocking,warnings:issues.filter(i=>!blocking.includes(i)),requiresHumanArtReview:true};
}
