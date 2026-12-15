import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight, BarChart3, Check, Clapperboard, CirclePlay, Layers3, Users, BookOpen } from 'lucide-react';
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
  return <div>
    {motionDemo.src ? <video className="csv-cat-player" src={motionDemo.src} controls controlsList="nodownload noremoteplayback" disablePictureInPicture playsInline preload="metadata" aria-label="Demonstração de Motion Graphics"/> :
      <div className="csv-cat-player csv-cat-demo-placeholder"><CirclePlay size={48} aria-hidden="true"/><strong>Motion Graphics</strong><span>Demonstração em preparação</span><small>O vídeo será exibido aqui após aprovação.</small></div>}
    <p className="csv-cat-small">Prévia para conhecer o estilo. Arquivos de criação e instruções completas não são disponibilizados publicamente.</p>
  </div>;
}

const styles = [
  { Icon: BarChart3, title: 'Infográficos animados', description: 'Gráficos, comparações e dados em movimento.' },
  { Icon: Users, title: 'Histórias com personagens', description: 'Personagens, ações e cenários para contar histórias, inclusive de fazenda.' },
  { Icon: Layers3, title: 'Cenários 2.5D', description: 'Camadas, profundidade e movimentos de câmera.' },
];

function Brand() {
  return <a href="/" className="csv-cat-brand"><Clapperboard size={25} aria-hidden="true"/> <span>crieseu<b>video.</b></span></a>;
}
function Catalog() {
  return <div className="csv-cat">
    <header className="csv-cat-header"><div className="csv-cat-wrap"><Brand/><nav className="csv-cat-nav" aria-label="Navegação"><a href="#estilos">Estilos</a><a href="#como-usar">Como usar</a></nav></div></header>
    <main className="csv-cat-wrap">
      <section className="csv-cat-hero">
        <p className="csv-cat-kicker">BIBLIOTECA DE ANIMAÇÕES · PRIMEIRA EDIÇÃO</p>
        <h1>Qual vídeo você quer <span>criar hoje?</span></h1>
        <p className="csv-cat-lead">Conheça estilos de animação, veja os exemplos e descubra o que você precisa para criar vídeos com IA.</p>
        <div className="csv-cat-actions"><a href="#estilos" className="csv-cat-action">Explorar estilos <ArrowRight size={18}/></a><a href="#como-usar" className="csv-cat-action csv-cat-secondary">Entenda o método</a></div>
      </section>
      <section id="estilos" className="csv-cat-section">
        <p className="csv-cat-kicker">CATÁLOGO</p><h2>Veja antes de criar.</h2><p className="csv-cat-sub">Compare os requisitos, o custo das ferramentas e o tempo de produção antes de escolher um estilo.</p>
        <article className="csv-cat-feature">
          <MotionDemo/>
          <div><span className="csv-cat-status">PRIMEIRO MÉTODO · EM VALIDAÇÃO</span><h3>Motion Graphics</h3><p className="csv-cat-sub">Explique ideias com números, textos, formas e transições. Ideal para curiosidades, tutoriais e explicações visuais.</p>
          <ul className="csv-cat-list"><li><Check size={18}/> Arquivo de instruções para IA</li><li><Check size={18}/> Exemplo de pedido pronto para adaptar</li><li><Check size={18}/> Animação HTML editável de referência</li></ul>
          <h4 className="csv-cat-req-title">O que você vai precisar</h4><Requirements items={requirements}/>
          <p className="csv-cat-small">Requisitos preliminares. Ainda estamos testando a compatibilidade com cada IA e seus planos. O método completo será disponibilizado após validação.</p></div>
        </article>
        <div className="csv-cat-grid">{styles.map(({Icon,title,description})=><article className="csv-cat-tile" key={title}><div className="csv-cat-art" aria-hidden="true"><Icon size={50} strokeWidth={1.4}/></div><span className="csv-cat-status muted">EM DESENVOLVIMENTO</span><h3>{title}</h3><p className="csv-cat-sub">{description}</p><Requirements items={pendingRequirements}/></article>)}</div>
      </section>
      <section id="como-usar" className="csv-cat-section"><p className="csv-cat-kicker">COMO USAR</p><h2>Da sua ideia à animação.</h2>
        <div className="csv-cat-step-grid">
          <div><span className="csv-cat-step">01 / ESCOLHA</span><h3>Veja o exemplo</h3><p className="csv-cat-sub">Escolha um estilo e veja a demonstração quando estiver disponível.</p></div>
          <div><span className="csv-cat-step">02 / PERSONALIZE</span><h3>Envie as instruções</h3><p className="csv-cat-sub">Com acesso ao método completo, envie as instruções a uma IA compatível e informe seu tema, roteiro e áudio, se houver.</p></div>
          <div><span className="csv-cat-step">03 / REVISE</span><h3>Confira e exporte</h3><p className="csv-cat-sub">Revise a animação e a sincronia. Exporte o vídeo quando sua ferramenta oferecer suporte, ou solicite o HTML editável.</p></div>
        </div>
        <details className="csv-cat-details"><summary>Preciso pagar por uma IA?</summary><p className="csv-cat-sub">Depende do estilo e da ferramenta. Vamos indicar os planos testados e os custos adicionais de cada método. Acesso gratuito à demonstração não significa que todas as etapas de produção sejam gratuitas.</p></details>
        <details className="csv-cat-details"><summary>O site gera vídeos automaticamente?</summary><p className="csv-cat-sub">Nesta edição, não. O foco é o catálogo de exemplos e instruções. A integração automática e o motor próprio ficam para uma etapa futura.</p></details>
      </section>
      <section className="csv-cat-section"><BookOpen size={24} aria-hidden="true"/><h2>Experimente com sua própria ideia.</h2><p className="csv-cat-sub">Conheça os exemplos e confira os requisitos de cada estilo. Os métodos completos serão disponibilizados após preparação e validação.</p><div className="csv-cat-actions"><a className="csv-cat-action" href="#estilos">Começar pelo Motion Graphics <ArrowRight size={18}/></a></div></section>
    </main>
    <footer className="csv-cat-footer"><div className="csv-cat-wrap"><Brand/><span>CrieSeuVideo © 2026 · Sem promessa de ganhos financeiros.</span></div></footer>
  </div>;
}