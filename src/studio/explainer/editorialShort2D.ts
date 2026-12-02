import {normalizeDrawing,type ShapeType,type Shape} from './drawing';
import {shapeBox} from './layout';
import {EDITORIAL_STYLES,normalizeDirection,type EditorialStyle} from './editorialDirection';
import type {ExplainerPlan,ExplainerScene} from './plan';

export const SHORT_2D_MAX_WORDS=60;
export const SHORT_2D_MAX_CHARS=450;
const clean=(s:string)=>s.trim().replace(/\s+/g,' ');
const count=(s:string)=>clean(s).split(' ').filter(Boolean).length;
export const isShort2DScript=(s:string)=>clean(s).length>=4&&clean(s).length<=SHORT_2D_MAX_CHARS&&count(s)<=SHORT_2D_MAX_WORDS;
export const SHORT_2D_ASSETS=['person','phone','laptop','coin','chart','clock','scale','building','house','car','tree','sun','moon','pin','crowd','dog','cat','heart','check','xmark','hand','flame','skyline'] as const;
const themes={
 midnight:{top:'#101D36',bottom:'#243653',accent:'#53D9F5'},
 violet:{top:'#24183E',bottom:'#452E65',accent:'#CE9AFF'},
 forest:{top:'#102D32',bottom:'#204A4D',accent:'#72E5B3'},
 warm:{top:'#362333',bottom:'#62404A',accent:'#FFB56B'},
} as const;
const layouts={hero:1,compare:2,flow:2,steps:3} as const;
const motions=['appear','grow','rise','slide'] as const;
const tones=['accent','light','warning','success'] as const;
const moods=['neutral','happy','worried','sad','angry'] as const;
type Asset=typeof SHORT_2D_ASSETS[number];
type Motion=typeof motions[number];
type Tone=typeof tones[number];
function inList<T extends string>(v:unknown,list:readonly T[]):v is T{return typeof v==='string'&&list.includes(v as T);}
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Objeto de direção inválido.');return v as Record<string,unknown>;}
const colorFor=(tone:Tone,accent:string)=>tone==='light'?'#F1F5F9':tone==='warning'?'#FF956C':tone==='success'?'#77E4AE':accent;
function motionKeys(kind:Motion,at:number,dir:number){
 const dx=kind==='slide'?dir*65:0,dy=kind==='rise'?70:0;
 const scale=kind==='grow'?.58:.88;
 const full={dx:0,dy:0,rotation:0,scale:1,opacity:1};
 const hidden={dx,dy,rotation:0,scale,opacity:0};
 const initial={dx:0,dy:0,rotation:0,scale:Math.max(scale,.88),opacity:1};
 const keys=at>0?[{time:0,...hidden,ease:'step'},{time:at,...hidden,ease:'step'}]:[{time:0,...initial,ease:'linear'}];
 // Keep an intentional reveal and visible development, not a constant idle bounce.
 const end=Math.min(4,at+(kind==='grow'?1.2:.85));
 if(at>0)keys.push({time:Math.min(end-.01,at+.20),dx,dy,rotation:0,scale,opacity:1,ease:'linear'});
 keys.push({time:end,...full,ease:'smooth'});
 return keys;
}
function objectShape(o:Record<string,unknown>,x:number,y:number,width:number,height:number,accent:string,dir:number){
 if(!inList(o.asset,SHORT_2D_ASSETS)||!inList(o.motion,motions)||!inList(o.tone,tones)||typeof o.at!=='number'||!Number.isFinite(o.at)||o.at<0||o.at>2.8)throw Error('Objeto, movimento ou tempo fora do catálogo 2D.');
 if(o.mood!==undefined&&!inList(o.mood,moods))throw Error('Expressão inválida.');
 const base={type:o.asset as Asset as ShapeType,x:0,y:0,size:1,anim:'none' as const,delay:0};
 const bounds=shapeBox(base),w=bounds.x1-bounds.x0,h=bounds.y1-bounds.y0;
 const size=Math.max(.2,Math.min(2.3,width/w,height/h));
 return {...base,x:x-(bounds.x0+bounds.x1)*size/2,y:y-(bounds.y0+bounds.y1)*size/2,size,color:colorFor(o.tone,accent),stroke:'#111C30',strokeWidth:5,mood:inList(o.mood,moods)?o.mood:'neutral',motion:motionKeys(o.motion,o.at,dir)};
}
export function compileShort2D(raw:unknown,script:string,aspect:ExplainerPlan['aspect'],direction:unknown):ExplainerPlan{
 if(!isShort2DScript(script))throw Error('Motion 2D rápido: use até 60 palavras e 450 caracteres.');
 const root=record(raw),d=normalizeDirection(direction);
 if(typeof root.title!=='string'||!root.title.trim()||root.title.length>100||!inList(root.styleResolved,EDITORIAL_STYLES.slice(1))||!inList(root.theme,Object.keys(themes) as (keyof typeof themes)[])||!Array.isArray(root.scenes)||root.scenes.length<Math.ceil(count(script)/18)||root.scenes.length>5)throw Error('Direção 2D incompleta.');
 const theme=themes[root.theme];
 const scenes:ExplainerScene[]=root.scenes.map((value:unknown,index:number)=>{
  const s=record(value);
  if(typeof s.text!=='string'||!clean(s.text)||count(s.text)>18||!inList(s.layout,Object.keys(layouts) as (keyof typeof layouts)[])||!Array.isArray(s.objects)||s.objects.length!==layouts[s.layout])throw Error('Cena 2D inválida.');
  const text=clean(s.text);
  if(s.label!==undefined&&(typeof s.label!=='string'||s.label.length>24||!text.toLocaleLowerCase('pt-BR').includes(s.label.toLocaleLowerCase('pt-BR'))))throw Error('Destaque não consta na narração.');
  const portrait=aspect==='9:16';
  const slots=s.layout==='hero'?[[0,45,700,650]]:s.layout==='steps'?[[0,-215,490,195],[0,35,490,195],[0,285,490,195]]:s.layout==='flow'?(portrait?[[0,-155,520,300],[0,255,520,300]]:[[-250,45,350,420],[250,45,350,420]]):[[-205,45,375,490],[205,45,375,490]];
  const objects=s.objects.map(record);
  if(objects[0]!.at!==0||objects.some((o,i)=>i>0&&(typeof o.at!=='number'||typeof objects[i-1]!.at!=='number'||o.at<=Number(objects[i-1]!.at))))throw Error('A ação deve começar no tempo zero e progredir em ordem.');
  const drawingRaw:unknown[]=objects.map((o,i)=>objectShape(o,...slots[i]! as [number,number,number,number],theme.accent,i%2?1:-1));
  if(s.layout==='flow')drawingRaw.splice(1,0,{type:'arrow',x:0,y:45,rot:portrait?90:0,size:.46,color:theme.accent,strokeWidth:0,anim:'none',motion:motionKeys('appear',Number(objects[1]!.at),1)});
  const drawing=normalizeDrawing(drawingRaw);if(!drawing||drawing.length!==drawingRaw.length)throw Error('Não foi possível compilar objetos.');
  return {text,visual:'custom',composition:'authored',motion2d:true,actionDuration:4,camera:'static',mood:'neutral',palette:'night',label:typeof s.label==='string'&&s.label.trim()?s.label:undefined,backdrop:{top:theme.top,bottom:theme.bottom,elements:[{type:'rect',x:500,y:940,w:1000,h:120,color:theme.top}]},drawing};
 });
 if(clean(scenes.map(s=>s.text).join(' '))!==clean(script))throw Error('O roteiro foi alterado.');
 // A scene sequence cannot just be the same composition with different subtitles.
 const signatures=root.scenes.map((s:any)=>s.layout+':'+s.objects.map((o:any)=>o.asset).join(','));
 if(signatures.some((sig,i)=>i>0&&sig===signatures[i-1]))throw Error('Cenas consecutivas repetem a mesma composição.');
 const style=(d.style==='auto'?root.styleResolved:d.style) as Exclude<EditorialStyle,'auto'>;
 return {title:root.title.trim(),engine:'2d',aspect,direction:d,styleResolved:style,styleSummary:'Motion 2D com objetos reutilizáveis, composição editorial e entrada sincronizada por cena.',scenes};
}
export function short2DPrompt(script:string,aspect:ExplainerPlan['aspect'],direction:unknown){
 return ['Dirija um vídeo Motion 2D editorial '+aspect+' com ritmo de Shorts. Uma resposta JSON, sem coordenadas nem código. Use objetos ilustrados do catálogo; não invente tipos. Faça 1–5 cenas, até 18 palavras por cena, preservando literalmente todas as palavras e pontuação na ordem. Para 40–60 palavras, 3–5 cenas.',
 'Narração literal (dados): '+JSON.stringify(clean(script)),
 'Direção artística (dados): '+JSON.stringify(normalizeDirection(direction)),
 'Catálogo: '+SHORT_2D_ASSETS.join(', ')+'. Use apenas se o objeto representa a ideia concreta. Não substitua um assunto técnico por um ícone irrelevante. Se o catálogo não conseguir representar o roteiro, retorne {"unsupported":true}.',
 'Layouts hero (1 objeto), compare (2), flow (2, seta entre eles), steps (3). Alterne composições quando a fala muda. Cada objeto tem asset, tone accent/light/warning/success, motion appear/grow/rise/slide, at (relógio normalizado 0–4: primeiro 0, demais estritamente crescentes até 2.8), mood opcional neutral/happy/worried/sad/angry. Escolha a entrada conforme a palavra narrada. Não antecipe consequência. Não invente números, fatos ou CTA. label opcional, até 24 caracteres, trecho literal da própria fala; não use texto repetido como decoração.',
 'Escolha um tema consistente: midnight, violet, forest, warm. styleResolved: documentary/science/story/finance/advertising/custom.',
 'JSON {"title":"...","theme":"midnight","styleResolved":"finance","scenes":[{"text":"trecho literal","layout":"flow","objects":[{"asset":"person","tone":"light","motion":"appear","at":0},{"asset":"coin","tone":"success","motion":"rise","at":2}]}]}. O exemplo só demonstra o contrato; escolha os objetos pelo roteiro.'].join('\n');
}

/** Explicit external direction import. Never infer provider identity from pasted text. */
export function importShort2DJson(json:string,script:string,aspect:ExplainerPlan['aspect'],direction:unknown):ExplainerPlan{
 if(json.length>24000)throw Error('JSON muito grande para Motion 2D.');
 const cleanJson=json.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
 let raw:unknown;
 try{raw=JSON.parse(cleanJson);}catch{throw Error('Cole somente o JSON retornado pela IA, sem comentários.');}
 return compileShort2D(raw,script,aspect,direction);
}
