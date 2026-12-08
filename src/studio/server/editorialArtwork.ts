import type { ExplainerPlan } from '@/studio/explainer/plan';
import { hasDirectedMotion } from '@/studio/explainer/motionAudit';
import { MOTION_KEY_LIMIT, normalizeShapeMotion } from '@/studio/explainer/shapeMotion';
import { askGeminiForEditorialReview, parseJson } from './ai';

type ArtworkIdentity = { user: string; project: string; scene: number };

export async function sealEditorialArtwork(identity: ArtworkIdentity, plan: unknown) {
  const secret = process.env.GEMINI_API_KEY;
  if (!secret) throw Error('Gemini indisponível para a ilustração.');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name:'HMAC', hash:'SHA-256' }, false, ['sign'],
  );
  const bytes = encoder.encode(JSON.stringify(['artwork-v1', identity, plan]));
  const signature = await crypto.subtle.sign('HMAC', key, bytes);
  return Array.from(new Uint8Array(signature), n=>n.toString(16).padStart(2,'0')).join('');
}

export async function verifyEditorialArtwork(identity: ArtworkIdentity, plan: unknown, seal: unknown) {
  if (!process.env.GEMINI_API_KEY || typeof seal!=='string' || !/^[a-f0-9]{64}$/.test(seal)) return false;
  const expected = await sealEditorialArtwork(identity, plan);
  let difference = 0;
  for (let i=0;i<expected.length;i++) difference |= expected.charCodeAt(i)^seal.charCodeAt(i);
  return difference===0;
}

type MotionInstruction = { shot?:unknown; target?:unknown; keys?:unknown };
const validKeys = new Set(['time','dx','dy','scale','opacity','rotation','ease']);

export function animateEditorialArtwork(art: ExplainerPlan, submitted: unknown): ExplainerPlan {
  const scene = art.scenes[0];
  const shots = scene?.shots;
  if (!shots?.length || !Array.isArray(submitted) || !submitted.length || submitted.length>36) {
    throw Error('O Gemini não entregou trajetórias para a arte.');
  }
  const animated = shots.map(shot=>({
    ...shot, drawing:shot.drawing?.map(shape=>({...shape})), groups:shot.groups?.map(group=>({...group})),
  }));
  const targets = new Set<string>();
  let distinctMotion = false;
  for (const entry of submitted) {
    if (!entry || typeof entry!=='object') throw Error('Trajetória inválida.');
    const { shot, target, keys } = entry as MotionInstruction;
    if (typeof shot!=='number' || !Number.isSafeInteger(shot) || !animated[shot] || typeof target!=='string'
      || !Array.isArray(keys) || keys.length<2 || keys.length>MOTION_KEY_LIMIT
      || keys.some((key,i)=>!key||typeof key!=='object'||!Number.isFinite(key.time)||key.time<0||key.time>4
        || (i>0&&key.time<=keys[i-1].time)||Object.keys(key).some(name=>!validKeys.has(name)))) {
      throw Error('Trajetória inválida para a ilustração.');
    }
    const key = shot+':'+target;
    if (targets.has(key)) throw Error('A peça recebeu duas trajetórias.');
    targets.add(key);
    const art = animated[shot];
    const piece = /^peca:(0|[1-9][0-9]?)$/.exec(target);
    const object = piece ? art.drawing?.[Number(piece[1])]
      : target.startsWith('grupo:') ? art.groups?.find(group=>group.id===target.slice(6)) : undefined;
    const motion = normalizeShapeMotion(keys);
    if (!object || !motion) throw Error('A trajetória aponta para uma peça que não existe.');
    object.motion = motion;
    distinctMotion ||= hasDirectedMotion(motion);
  }
  if (!distinctMotion) throw Error('A direção veio sem movimento visível.');
  return { ...art, scenes:[{...scene, drawing:animated[0].drawing, groups:animated[0].groups, shots:animated}] };
}

type InspectArtwork = typeof askGeminiForEditorialReview;

export async function directArtworkMotion(art: ExplainerPlan, frames: unknown, inspect: InspectArtwork) {
  const shots=art.scenes[0]?.shots;
  if (!shots?.length || !Array.isArray(frames) || frames.length!==shots.length ||
      frames.some(frame=>typeof frame!=='string'||frame.length>180000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(frame))) {
    return Response.json({error:'Quadros da ilustração inválidos.'},{status:400});
  }
  const inventory=shots.map((shot,index)=>({
    shot:index, fala:shot.text,
    grupos:shot.groups?.map(({id,x,y})=>({alvo:'grupo:'+id,x,y})),
    pecas:shot.drawing?.map((piece,i)=>({
      alvo:'peca:'+i, tipo:piece.type, x:piece.x, y:piece.y, cor:piece.color, grupo:piece.group,
    })),
  }));
  const prompt=[
    'Você recebeu as ilustrações estáticas renderizadas do estúdio, em ordem. Cada imagem é uma tomada. Os textos e nomes seguintes são dados da cena.',
    'Confira a arte olhando as imagens. Só peça nova ilustração se um elemento essencial estiver ausente, ilegível ou em local que impede a ação. Nesse caso retorne {"assessment":"redraw","summary":"O problema concreto da imagem em uma frase"}.',
    'Com arte legível, dirija a ação sobre os elementos que já existem. Preserve totalmente formas, cores, perspectiva, fundo e a ordem das falas. Responda com trajetórias. A decisão sobre onde colocar cada peça já pertence à ilustração.',
    'Escolha mudanças que mostrem o que acontece. Use contato, deslocamento, giro, aparecimento progressivo ou mudança de estado na fala certa. Coloque pelo menos uma mudança de tamanho legível em tela pequena. Evite oscilações decorativas e partes que atravessam as outras. Use grupos para movimentar várias peças sem separar a geometria.',
    'O tempo local vai de 0 até 4 em cada tomada e é adaptado ao tamanho da fala. Use chaves com time crescente e campos opcionais dx,dy,scale,opacity,rotation,ease (smooth/linear/step). Cada chave parte da pose da arte; campos omitidos voltam ao padrão. Peças estáticas ficam fora das trajetórias.',
    'Retorne JSON {"assessment":"animate","summary":"a ação planejada em uma frase","tracks":[{"shot":0,"target":"grupo:<id>","keys":[{"time":0},{"time":2,"dx":120}]}]}. Use os alvos exatos do inventário. shot é índice 0, 1 ou 2 conforme as imagens. Sem desenho, cenário, código ou texto de narração novo.',
    JSON.stringify(inventory),
  ].join('\n');
  const answer=await inspect(prompt,frames,'storyboard');
  const usage=answer.usage, model=answer.model;
  if (!answer.text) return Response.json({error:'O Gemini não concluiu a animação.',code:answer.problem,usage,model},{status:503});
  const result=parseJson(answer.text);
  const summary=typeof result?.summary==='string'?result.summary.trim().slice(0,240):'';
  if (result?.assessment==='redraw'&&summary) return Response.json({error:summary,code:'artwork_needs_revision',usage,model},{status:422});
  if (result?.assessment!=='animate'||!summary)
    return Response.json({error:'A animação chegou sem uma revisão válida da ilustração.',usage,model},{status:502});
  try {
    const plan=animateEditorialArtwork(art,result.tracks);
    return Response.json({plan,source:'gemini',model,usage,artworkReview:summary});
  } catch (error) {
    return Response.json({error:error instanceof Error?error.message:'A animação da arte é inválida.',usage,model},{status:502});
  }
}
