import { useEffect, useState } from 'react';
import { CirclePlay, Film, ArrowUpRight } from 'lucide-react';
import './reference-gallery.css';

type Group = 'metodos' | 'projetos' | 'revisoes';
type Entry = { id: string; title: string; group: Group; label: string; description: string };
const entries: Entry[] = [
  {id:'motion-01',title:'Ideias em Movimento',group:'metodos',label:'01 · Motion graphics',description:'Tipografia, formas, ritmo e explicação visual.'},
  {id:'camadas-02',title:'Mundos em Camadas',group:'metodos',label:'02 · 2.5D',description:'Profundidade, paralaxe e movimento de câmera.'},
  {id:'dimensao-03',title:'Uma Nova Dimensão',group:'metodos',label:'03 · 3D experimental',description:'Demonstração de pesquisa, não disponível para compra como modo 3D.'},
  {id:'historias-04',title:'Histórias que Ganham Vida',group:'metodos',label:'04 · Personagens 2D',description:'Personagens e narrativa com poses e expressões.'},
  {id:'imaginacao-05',title:'Além da Imaginação',group:'metodos',label:'05 · Cinematográfico ilustrado',description:'Composição, iluminação e atmosfera narrativa.'},
  {id:'cabos',title:'Cabos submarinos',group:'projetos',label:'Projeto · Explicativo',description:'Exemplo de montagem em sequência.'},
  {id:'pc',title:'Otimize o PC',group:'projetos',label:'Projeto · Tecnologia',description:'Exemplo de motion explicativo.'},
  {id:'999',title:'Poder dos 999',group:'projetos',label:'Projeto · Narrado',description:'Exemplo de vídeo com narração.'},
  {id:'cidade',title:'A Cidade dos Três Pulos',group:'projetos',label:'Projeto · Narrativa',description:'Experimento de narrativa animada.'},
  {id:'luz',title:'A Última Luz da Rua',group:'projetos',label:'Projeto · Narrativa',description:'Experimento de composição e narrativa.'},
  {id:'rev-02',title:'Demonstrativo 02 original',group:'revisoes',label:'2.5D · versão inicial',description:'Arquivo histórico para comparação com a V2.'},
  {id:'rev-02-narrado',title:'Demonstrativo 02 narrado',group:'revisoes',label:'2.5D · revisão',description:'Arquivo histórico de narração.'},
  {id:'rev-03',title:'Demonstrativo 03 original',group:'revisoes',label:'3D · versão inicial',description:'Experimento anterior à V2.'},
  {id:'rev-04',title:'Demonstrativo 04 original',group:'revisoes',label:'2D · versão inicial',description:'Arquivo anterior às revisões de personagem.'},
  {id:'rev-04-v2',title:'Demonstrativo 04 V2',group:'revisoes',label:'2D · revisão intermediária',description:'Arquivo anterior à V3.'},
];
const groups: {id: Group; title:string}[] = [
  {id:'metodos',title:'Cinco estilos'},
  {id:'projetos',title:'Outros projetos'},
  {id:'revisoes',title:'Histórico de revisões'},
];
const mediaBase='/referencias/';
type Media = {id: string; duration: number; audio: boolean};
type MediaState = {status:'loading'|'ready'|'unavailable'; items:Media[]};

export function ReferenceGallery() {
  const [group,setGroup]=useState<Group>('metodos');
  const [active,setActive]=useState<string|null>(null);
  const [failed,setFailed]=useState<string[]>([]);
  const [media,setMedia]=useState<MediaState>({status:'loading',items:[]});
  useEffect(()=>{
    const controller=new AbortController();
    fetch(mediaBase+'manifest.json',{signal:controller.signal,cache:'no-cache'})
      .then(response=>{if(!response.ok)throw new Error('Manifest unavailable');return response.json();})
      .then((payload:unknown)=>{
        if(controller.signal.aborted)return;
        const list=(payload as {items?:unknown})?.items;
        if(!Array.isArray(list))throw new Error('Invalid manifest');
        const items:Media[]=list.filter((item):item is Media=>Boolean(item && typeof item==='object' && entries.some(e=>e.id===item.id) && typeof item.duration==='number' && Number.isFinite(item.duration) && item.duration>0 && typeof item.audio==='boolean'));
        setMedia({status:items.length?'ready':'unavailable',items});
      })
      .catch(()=>{if(!controller.signal.aborted)setMedia({status:'unavailable',items:[]});});
    return ()=>controller.abort();
  },[]);
  return <section id="exemplos" className="csv2-reference csv2-container" aria-labelledby="csv2-reference-title">
    <div className="csv2-section-intro">
      <p className="csv2-kicker"><span className="csv2-kicker-line"/> PORTFÓLIO DE PRODUÇÃO</p>
      <h2 id="csv2-reference-title">Veja o que já criamos.<br/><span>Cinco caminhos para sua ideia.</span></h2>
      <p>Referências de produção, feitas em diferentes testes e fluxos. Nem todos os estilos são recursos disponíveis no estúdio atual, e cada novo resultado depende do roteiro e da revisão.</p>
    </div>
    <div className="csv2-ref-filters" role="group" aria-label="Filtrar exemplos">
      {groups.map(item=><button key={item.id} type="button" aria-pressed={group===item.id} onClick={()=>{setGroup(item.id);setActive(null);}}>{item.title}</button>)}
    </div>
    {media.status==='loading' && <p role="status" className="csv2-ref-notice">Verificando disponibilidade dos vídeos…</p>}
    {media.status==='unavailable' && <p role="status" className="csv2-ref-notice">O catálogo está disponível. Os arquivos de vídeo ainda não foram publicados neste ambiente.</p>}
    <div className="csv2-ref-grid">
      {entries.filter(item=>item.group===group).map(item=>{
        const file=media.items.find(m=>m.id===item.id);
        const available=Boolean(file)&&!failed.includes(item.id);
        return <article key={item.id} className="csv2-ref-card">
          <div className="csv2-ref-screen">
            {available && active===item.id
              ? <video key={item.id} aria-label={item.title} controls autoPlay playsInline preload="metadata" poster={mediaBase+item.id+'.jpg'} src={mediaBase+item.id+'.mp4'} onError={()=>{setFailed(previous=>[...previous,item.id]);setActive(null);}}/>
              : available
                ? <button type="button" className="csv2-ref-play" onClick={()=>setActive(item.id)} aria-label={'Reproduzir '+item.title}><img src={mediaBase+item.id+'.jpg'} alt="" loading="lazy" onError={event=>{event.currentTarget.style.visibility='hidden';}}/><span><CirclePlay size={46} strokeWidth={1.6}/></span></button>
                : <div className="csv2-ref-placeholder"><Film size={38} strokeWidth={1.3}/><span>{failed.includes(item.id)?'Não foi possível reproduzir':'Vídeo ainda não publicado'}</span></div>}
          </div>
          <div className="csv2-ref-info">
            <p className="csv2-ref-label">{item.label}</p><h3>{item.title}</h3>
            <p>{item.description}</p>
            {file && <small>{Math.round(file.duration)} s · {file.audio?'Com áudio':'Sem áudio'}</small>}
          </div>
        </article>;
      })}
    </div>
    <div className="csv2-ref-end"><p>O estúdio atual trabalha com 2D e 2.5D. As demais técnicas permanecem como referências de pesquisa.</p><a className="csv2-link-arrow" href="/estudio">Conhecer o estúdio <ArrowUpRight size={18}/></a></div>
  </section>;
}
