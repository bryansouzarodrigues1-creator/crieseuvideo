import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight, BarChart3, Check, Clapperboard, Download, Layers3, Users, BookOpen } from 'lucide-react';
import '../catalogo.css';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'CrieSeuVideo | Escolha seu estilo de animação' },
      { name: 'description', content: 'Veja exemplos de animação e experimente instruções para criar vídeos com ferramentas de IA compatíveis.' },
      { property: 'og:title', content: 'CrieSeuVideo — Sua ideia em movimento' },
      { property: 'og:description', content: 'Explore estilos de animação, exemplos e métodos de criação com IA.' },
      { property: 'og:type', content: 'website' },
    ],
  }),
  component: Catalog,
});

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
        <p className="csv-cat-lead">Conheça estilos de animação, experimente exemplos e use arquivos de instruções para orientar sua IA na criação de vídeos.</p>
        <div className="csv-cat-actions"><a href="#estilos" className="csv-cat-action">Explorar estilos <ArrowRight size={18}/></a><a href="#como-usar" className="csv-cat-action csv-cat-secondary">Entenda o método</a></div>
      </section>
      <section id="estilos" className="csv-cat-section">
        <p className="csv-cat-kicker">CATÁLOGO</p><h2>Veja antes de criar.</h2><p className="csv-cat-sub">Comece por uma amostra gratuita. Os outros estilos estão sendo preparados.</p>
        <article className="csv-cat-feature">
          <div><iframe className="csv-cat-player" src="/catalogo/motion-exemplo.html" title="Animação de exemplo de Motion Graphics" loading="lazy" sandbox="allow-scripts"/><p className="csv-cat-small">Demonstração interativa de 8 segundos, sem áudio. Pressione Reproduzir.</p></div>
          <div><span className="csv-cat-status">AMOSTRA GRATUITA · V1</span><h3>Motion Graphics</h3><p className="csv-cat-sub">Explique ideias com números, textos, formas e transições. Ideal para curiosidades, tutoriais e explicações visuais.</p>
          <ul className="csv-cat-list"><li><Check size={18}/> Arquivo de instruções para IA</li><li><Check size={18}/> Exemplo de pedido pronto para adaptar</li><li><Check size={18}/> Animação HTML editável de referência</li></ul>
          <div className="csv-cat-actions"><a className="csv-cat-action" href="/catalogo/motion-instrucoes.txt" download="CrieSeuVideo_Motion_Instrucoes.txt"><Download size={18}/> Baixar instruções</a><a className="csv-cat-action csv-cat-secondary" href="/catalogo/motion-exemplo.html" download="CrieSeuVideo_Motion_Exemplo.html">Baixar HTML</a></div>
          <p className="csv-cat-small">Amostra de um método, não um gerador automático. O resultado e a possibilidade de exportar MP4 dependem da ferramenta de IA utilizada. Não exige uma chave de API do CrieSeuVideo.</p></div>
        </article>
        <div className="csv-cat-grid">{styles.map(({Icon,title,description})=><article className="csv-cat-tile" key={title}><div className="csv-cat-art" aria-hidden="true"><Icon size={50} strokeWidth={1.4}/></div><span className="csv-cat-status muted">EM DESENVOLVIMENTO</span><h3>{title}</h3><p className="csv-cat-sub">{description}</p></article>)}</div>
      </section>
      <section id="como-usar" className="csv-cat-section"><p className="csv-cat-kicker">COMO USAR</p><h2>Da sua ideia à animação.</h2>
        <div className="csv-cat-step-grid">
          <div><span className="csv-cat-step">01 / ESCOLHA</span><h3>Veja o exemplo</h3><p className="csv-cat-sub">Escolha um estilo disponível e observe como os elementos se movimentam.</p></div>
          <div><span className="csv-cat-step">02 / PERSONALIZE</span><h3>Envie as instruções</h3><p className="csv-cat-sub">Anexe o arquivo de texto a uma IA compatível, como ChatGPT ou Gemini, e informe seu tema, roteiro e áudio, se houver.</p></div>
          <div><span className="csv-cat-step">03 / REVISE</span><h3>Confira e exporte</h3><p className="csv-cat-sub">Revise a animação e a sincronia. Exporte o vídeo quando sua ferramenta oferecer suporte, ou solicite o HTML editável.</p></div>
        </div>
        <details className="csv-cat-details"><summary>Preciso pagar por uma IA?</summary><p className="csv-cat-sub">A amostra é gratuita. Cada ferramenta tem seus próprios limites, planos e capacidades; algumas não conseguem produzir ou exportar arquivos de vídeo.</p></details>
        <details className="csv-cat-details"><summary>O site gera vídeos automaticamente?</summary><p className="csv-cat-sub">Nesta edição, não. O foco é o catálogo de exemplos e instruções. A integração automática e o motor próprio ficam para uma etapa futura.</p></details>
      </section>
      <section className="csv-cat-section"><BookOpen size={24} aria-hidden="true"/><h2>Experimente com sua própria ideia.</h2><p className="csv-cat-sub">O primeiro pacote é uma amostra para conhecer e testar o método. Os demais estilos serão disponibilizados após preparação e validação.</p><div className="csv-cat-actions"><a className="csv-cat-action" href="#estilos">Começar pelo Motion Graphics <ArrowRight size={18}/></a></div></section>
    </main>
    <footer className="csv-cat-footer"><div className="csv-cat-wrap"><Brand/><span>CrieSeuVideo © 2026 · Sem promessa de ganhos financeiros.</span></div></footer>
  </div>;
}