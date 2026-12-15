import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight, BarChart3, Check, Clapperboard, CirclePlay, Layers3, Users, BookOpen } from 'lucide-react';
import { useState } from 'react';
import '../catalogo.css';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'CrieSeuVideo | Escolha seu estilo de animação' },
      { name: 'description', content: 'Conheça demonstrações, requisitos e métodos de criação de vídeos com ferramentas de IA compatíveis.' },
      { property: 'og:title', content: 'CrieSeuVideo — Sua ideia em movimento' },
      { property: 'og:description', content: 'Explore estilos de animação, exemplos e métodos de criação com IA.' },
      { property: 'og:type', content: 'website' },
    ],
  }),
  component: Catalog,
});

// Add only approved, watermarked demonstration videos to the public catalog.
const motionDemo: { src: string | null } = { src: null };

const requirements = [
  { label: 'IA necessária', value: 'IA que gere código ou animações' },
  { label: 'Plano de IA', value: 'Opção gratuita em validação; plano pago não é obrigatório para todos os fluxos' },
  { label: 'Custo adicional', value: 'A confirmar após testes com ferramentas gratuitas e pagas' },
  { label: 'O que preparar', value: 'Tema ou roteiro; áudio opcional; navegador' },
  { label: 'Tempo de produção', value: 'Em medição — varia com roteiro, revisão e exportação' },
  { label: 'Dificuldade', value: 'Iniciante · estimativa inicial' },
  { label: 'Exportação', value: 'HTML; MP4 quando a ferramenta permitir' },
];
const pendingRequirements = [
  { label: 'IA e plano', value: 'Em avaliação' },
  { label: 'Materiais', value: 'Em avaliação' },
  { label: 'Custo adicional e tempo', value: 'A confirmar com testes' },
];

function Requirements({ items }: { items: { label: string; value: string }[] }) {
  return <dl className="csv-cat-req">{items.map(({label,value})=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function MotionDemo() {
  const [playing, setPlaying] = useState(false);
  return <div>
    {motionDemo.src ? (playing ? <div>
      <video className="csv-cat-player" src={motionDemo.src} controls controlsList="nodownload noremoteplayback" disablePictureInPicture playsInline preload="none" aria-label="Demonstração do Método 01"/>
      <button type="button" className="csv-cat-action csv-cat-secondary" onClick={()=>setPlaying(false)}>Fechar vídeo</button>
    </div> : <button type="button" className="csv-cat-player csv-cat-demo-placeholder" onClick={()=>setPlaying(true)} aria-label="Abrir demonstração opcional do Método 01"><CirclePlay size={48} aria-hidden="true"/><strong>Demonstrativo 01</strong><span>Assistir ao exemplo · 37 s</span><small>Reprodução opcional</small></button>) :
      <div className="csv-cat-player csv-cat-demo-placeholder"><CirclePlay size={48} aria-hidden="true"/><strong>Demonstrativo 01</strong><span>Vídeo em revisão</span><small>Você já pode consultar as informações do método.</small></div>}
    <p className="csv-cat-small">Assistir é opcional. Consulte os detalhes do método sem reproduzir o vídeo.</p>
  </div>;
}

const styles = [
  { Icon: BarChart3, title: 'Demonstrativo 02 — Dados em movimento', description: 'Gráficos, comparações e dados em movimento.' },
  { Icon: Users, title: 'Demonstrativo 03 — Histórias de fazenda', description: 'Personagens, ações e cenários para contar histórias, inclusive de fazenda.' },
  { Icon: Layers3, title: 'Demonstrativo 04 — Mundos em camadas', description: 'Camadas, profundidade e movimentos de câmera.' },
];

function Brand() {
  return <a href="/" className="csv-cat-brand"><Clapperboard size={25} aria-hidden="true"/> <span>crieseu<b>video.</b></span></a>;
}
type Device = 'mobile' | 'desktop' | '';
function Catalog() {
  const [device, setDevice] = useState<Device>('');
  const selectedRequirements = requirements.map(item => item.label === 'O que preparar' ? {...item, value: device === 'mobile' ? 'Celular, navegador, roteiro e gravador de tela; fluxo em testes' : device === 'desktop' ? 'Computador, navegador, roteiro e ferramenta de exportação; fluxo em testes' : 'Tema ou roteiro; áudio opcional; navegador'} : item);
  return <div className="csv-cat">
    <header className="csv-cat-header"><div className="csv-cat-wrap"><Brand/><nav className="csv-cat-nav" aria-label="Navegação"><a href="#estilos">Estilos</a><a href="#como-usar">Como usar</a></nav></div></header>
    <main className="csv-cat-wrap">
      <section className="csv-cat-hero">
        <p className="csv-cat-kicker">BIBLIOTECA DE ANIMAÇÕES · PRIMEIRA EDIÇÃO</p>
        <h1>Qual vídeo você quer <span>criar hoje?</span></h1>
        <p className="csv-cat-lead">Escolha o estilo que combina com você. Assista aos exemplos se quiser e confira o que precisa para criar seus vídeos.</p>
        <div className="csv-cat-actions"><a href="#estilos" className="csv-cat-action">Explorar estilos <ArrowRight size={18}/></a><a href="#como-usar" className="csv-cat-action csv-cat-secondary">Entenda o método</a></div>
      </section>
      <section id="estilos" className="csv-cat-section">
        <p className="csv-cat-kicker">CATÁLOGO</p><h2>Escolha seu estilo.</h2><p className="csv-cat-sub">Compare os requisitos, o custo das ferramentas e o tempo de produção antes de escolher um estilo.</p>

        <article className="csv-cat-feature">
          <MotionDemo/>
          <div><span className="csv-cat-status">PRIMEIRO MÉTODO · EM VALIDAÇÃO</span><h3>Demonstrativo 01 — Ideias em movimento</h3><p className="csv-cat-sub">Explique ideias com números, textos, formas e transições. Ideal para curiosidades, tutoriais e explicações visuais.</p>
          <details className="csv-cat-details"><summary>O que vou receber?</summary><ul className="csv-cat-list"><li><Check size={18}/> Arquivo de instruções para IA</li><li><Check size={18}/> Exemplo de pedido pronto para adaptar</li><li><Check size={18}/> Animação HTML editável de referência</li></ul></details>
          <Requirements items={[{label:'Onde posso criar?',value:'Celular em teste · computador a validar'},{label:'Preciso pagar uma IA?',value:'Animação gratuita no teste relatado; fluxo completo em validação'},{label:'Quanto tempo leva?',value:'Em medição'},{label:'É difícil?',value:'Iniciante · estimativa inicial'}]}/>
          <details className="csv-cat-details"><summary>O que vou precisar?</summary><Requirements items={selectedRequirements}/>        <fieldset className="csv-cat-device">
          <legend>Você vai usar celular ou computador?</legend>
          <p className="csv-cat-sub">Escolha seu dispositivo para ver as orientações correspondentes. Você pode mudar a escolha a qualquer momento.</p>
          <div className="csv-cat-device-options">
            <label className={device === 'mobile' ? 'selected' : ''}><input type="radio" name="device" value="mobile" checked={device === 'mobile'} onChange={()=>setDevice('mobile')}/> Celular</label>
            <label className={device === 'desktop' ? 'selected' : ''}><input type="radio" name="device" value="desktop" checked={device === 'desktop'} onChange={()=>setDevice('desktop')}/> Computador</label>
          </div>
          {device && <p className="csv-cat-small" aria-live="polite">{device === 'mobile' ? 'Celular: navegador e ferramenta de gravação ou exportação. Fluxo em teste.' : 'Computador: navegador e ferramenta de exportação. Fluxo em teste.'}</p>}
        </fieldset></details>
          <details className="csv-cat-details"><summary>O que pode dar errado?</summary><p className="csv-cat-sub">Cotas de uso variáveis, sobreposição de elementos em telas pequenas, diferenças entre gerações, sincronização de áudio e exportação externa de vídeo. O processo está em testes.</p></details>
          <p className="csv-cat-small">Requisitos preliminares. Ainda estamos testando a compatibilidade com cada IA e seus planos. O método completo será disponibilizado após validação.</p></div>
        </article>
        <div className="csv-cat-grid">{styles.map(({Icon,title,description})=><article className="csv-cat-tile" key={title}><div className="csv-cat-art" aria-hidden="true"><Icon size={50} strokeWidth={1.4}/></div><span className="csv-cat-status muted">EM DESENVOLVIMENTO</span><h3>{title}</h3><p className="csv-cat-sub">{description}</p><Requirements items={pendingRequirements}/></article>)}</div>
      </section>
      <section id="como-usar" className="csv-cat-section"><p className="csv-cat-kicker">COMO USAR</p><h2>Da sua ideia à animação.</h2>
        <div className="csv-cat-step-grid">
          <div><span className="csv-cat-step">01 / ESCOLHA</span><h3>Escolha seu estilo</h3><p className="csv-cat-sub">Compare as opções. Assista à demonstração se quiser.</p></div>
          <div><span className="csv-cat-step">02 / PERSONALIZE</span><h3>Envie as instruções</h3><p className="csv-cat-sub">Com acesso ao método completo, envie as instruções a uma IA compatível e informe seu tema, roteiro e áudio, se houver.</p></div>
          <div><span className="csv-cat-step">03 / REVISE</span><h3>Confira e exporte</h3><p className="csv-cat-sub">Revise a animação e a sincronia. Exporte o vídeo quando sua ferramenta oferecer suporte, ou solicite o HTML editável.</p></div>
        </div>
        <details className="csv-cat-details"><summary>Preciso pagar por uma IA?</summary><p className="csv-cat-sub">Depende do estilo e da ferramenta. Vamos indicar os planos testados e os custos adicionais de cada método. Acesso gratuito à demonstração não significa que todas as etapas de produção sejam gratuitas.</p></details>
        <details className="csv-cat-details"><summary>O site gera vídeos automaticamente?</summary><p className="csv-cat-sub">Nesta edição, não. O foco é o catálogo de exemplos e instruções. A integração automática e o motor próprio ficam para uma etapa futura.</p></details>
      </section>
      <section className="csv-cat-section"><BookOpen size={24} aria-hidden="true"/><h2>Experimente com sua própria ideia.</h2><p className="csv-cat-sub">Conheça os exemplos e confira os requisitos de cada estilo. Os métodos completos serão disponibilizados após preparação e validação.</p><div className="csv-cat-actions"><a className="csv-cat-action" href="#estilos">Conhecer o Demonstrativo 01 <ArrowRight size={18}/></a></div></section>
    </main>
    <footer className="csv-cat-footer"><div className="csv-cat-wrap"><Brand/><span>CrieSeuVideo © 2026 · Sem promessa de ganhos financeiros.</span></div></footer>
  </div>;
}