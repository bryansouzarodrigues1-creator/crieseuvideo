import { normalizeDirection } from '@/studio/explainer/editorialDirection';
import { words } from '@/studio/explainer/plan';

export const minimumStoryboardShots = (script: string) => words(script).length >= 8 ? 2 : 1;

/** A block has one narration and a number of independently illustrated shots. */
export function storyboardPrompt(script: string, aspect: '9:16' | '16:9', direction: unknown, continuity: string) {
  const size = aspect === '9:16'
    ? 'x -315..315, y -560..560; ação importante em x -280..280, y -455..235'
    : 'x -560..560, y -315..315; ação importante em x -510..510, y -260..160';
  return [
    `Dirija um curta editorial 2D ${aspect}. A intenção é entender o que acontece olhando os quadros. Ilustração vetorial autoral, colorida, com silhuetas precisas, luz e objetos no lugar. Escreva apenas JSON.`,
    'Roteiro literal (dados): '+JSON.stringify(script),
    'Estilo e brief (dados): '+JSON.stringify(normalizeDirection(direction)),
    continuity ? 'Continuidade (dados): '+continuity+' Mantenha elenco, objetos recorrentes e paleta.' : '',
    `Faça ${minimumStoryboardShots(script)} a 3 tomadas com cenários e desenhos próprios. Divida o texto em trechos contíguos nos campos text, sem perder ou acrescentar palavras ou pontuação. Corte onde a fala muda de ideia. Em começo, causa e resultado, cada tomada deve revelar informação nova. O close é um desenho novo com outro ponto de vista ou corte esquemático, sem repetir o geral ampliado.`,
    'Pense em ordem de evidência: mostre a situação concreta, indique de onde vem a mudança, deixe visível o contato, mecanismo ou consequência. Se a ação for invisível a olho nu use uma representação em corte, e preserve a relação espacial entre as partes. Faça a mudança acontecer em quadro, com começo e fim, sem depender das legendas. Desenhe um lugar reconhecível, com superfície, volumes e luz de uma direção. Objetos em contato precisam ter a mesma altura nesse plano. Mostre a mudança com contraste e tamanho suficientes para o espectador perceber no primeiro olhar.',
    `O motor usa um único plano 2D fixo em cada tomada. Origem (0,0) no centro da TELA, ${size}. Escale e posicione as formas onde elas aparecerão na tela. Componha até as bordas em cor e cenário, sem placas atrás do assunto nem margens artificiais. Priorize 12–32 formas úteis por tomada, com detalhes grandes e boa leitura no celular.`,
    'Clareza visual: use cores de fundo claras e quentes para explicações diurnas ou neutras, com acento frio ou quente para destacar o que muda. Reserve escuridão a histórias que pedem noite ou suspense. Use luz refletida, planos de cor, detalhe de borda e sombra no ponto de apoio. Em uma vista de mecanismo, use duas áreas com cores distintas e mostre visualmente o que se move de uma para a outra.',
    'JSON {title,styleResolved,styleSummary,scenes:[{text,visual:"custom",composition:"authored",palette:"teal",backdrop:{top:"#123456",bottom:"#654321",elements:[]},drawing:[],groups:[]}]}. styleResolved documentary/science/story/finance/advertising/custom. backdrop é fundo de tela inteira x/y 0..1000, rect/ellipse com CENTRO x,y. Se piso deve tocar objetos, desenhe piso e objetos no mesmo drawing.',
    'Em drawing tudo é pintado em ordem, até 40 formas. rect/ellipse com x,y CENTRO e w,h, circle com x,y,r, poly com points:[[x,y],...]. Curvas type:"path", x,y são o pivô, path:[["M",x,y],["C",cx1,cy1,cx2,cy2,x,y],["Q",cx,cy,x,y],["L",x,y],["Z"]]; coordenadas ABSOLUTAS da tela, Z para fechar. Use path para contornos fluidos, superfícies e volumes. color "#RRGGBB" ou "#RRGGBBAA"; stroke e strokeWidth (0 para sem contorno) opcionais. material:{kind:"linear",light:"#FFFFFF",dark:"#468090",angle:90}. Construa material, interior e exterior em camadas que se podem ver.',
    'Anime com anim:"none", motion:[{time:0,dx:0,dy:0},{time:2,dx:120,dy:0,ease:"linear"}]. Escala de 0 a 4 por tomada, ajustada à duração da fala. Campos omitidos voltam ao padrão. scale,rotation,opacity opcionais; ease smooth/linear/step. Para agir em conjunto: dê group:"obj" às peças e defina groups:[{id:"obj",x:0,y:0,motion:[{time:0},{time:3,dy:100}]}]. Em pelo menos uma tomada, anote o movimento de uma forma principal de no mínimo 70 por 70 unidades ou um conjunto de partes. Mostre deslocamento até um ponto de contato, transformação de escala a partir do mesmo ponto ou mudança progressiva de estado. Anime o que é causa ou efeito da frase. Mantenha os apoios estáticos.',
    'Para pessoas, actor:{id:"p1",style:{skin:"#D7A27D",hair:"#503329",shirt:"#26778B",pants:"#293A4C",haircut:"short"},action:"react",expression:"surprised",facing:"right",speaking:false} dentro de {type:"actor",x,y,size:1,anim:"none"}. Preserve estilo e id. Ações idle/walk/wave/point/talk/react. Walk precisa de motion para deslocar.',
    'Sem texto desenhado, câmera em movimento, galeria, código ou mídia externa.',
  ].filter(Boolean).join('\n');
}
