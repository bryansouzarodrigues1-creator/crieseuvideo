import type { Direction, CastMember, Verb } from '../direction/direction';
import type { ProgramSource, Vec3 } from '../score';

/**
 * "Quanto espaço ocupa R$ 1 bilhão em notas de cem?" — 7 cenas, escrito à mão como Direction (elenco + verbos).
 * Fatos: a nota de R$ 100 mede 70 x 156 mm (Banco Central); 1 bilhão / 100 = 10 milhões de notas;
 * 10.000.000 x 0,07 m x 0,156 m = 109.200 m2, ou 15,3 campos de 105 x 68 m (7.140 m2).
 * O campo é desenhado em 1:10 e o tapete de notas cobre 15,3 campos na mesma escala.
 */
const V = (x: number, y: number, z: number): Vec3 => [x, y, z];

export const UM_BILHAO_LINES = [
  'Você conseguiria carregar um bilhão de reais?',
  'No extrato, é só um número: um, e nove zeros.',
  'Mas e se fosse tudo em dinheiro vivo, em notas de cem?',
  'Seriam dez milhões de notas.',
  'Cada uma mede sete por quinze vírgula seis centímetros.',
  'Deitadas lado a lado, elas cobririam mais de quinze campos de futebol.',
  'Por isso, bilhão de verdade quase nunca é dinheiro vivo. É só um número num extrato.',
] as const;

/** Duração de cada cena = fala (medida no áudio) + respiro. */
export const sourcesFor = (speech: number[], pad = 0.75): ProgramSource[] =>
  UM_BILHAO_LINES.map((text, i) => ({ sourceId: `s${i + 1}`, text, duration: +(speech[i] + pad).toFixed(2) }));

// Campo de futebol em 1:20 (105 x 68 m -> 5,25 x 3,4 m), deitado para caber na tela vertical: 3 colunas x 5 linhas.
const COLS = 3, ROWS = 5, FW = 3.4, FH = 5.25, FIELD_Z = -40;
const fields = Array.from({ length: COLS * ROWS }, (_, i) => i);
// Paletes: camada de baixo 5 x 3 e, por cima, 3 x 3 (a montanha de dinheiro).
type P = { id: string; at: Vec3 };
const pallets: P[] = [
  ...Array.from({ length: 15 }, (_, i): P => ({ id: `p${i}`, at: V(-3 + 1.5 * (i % 5), 0, -1.8 - 1.5 * Math.floor(i / 5)) })),
  ...Array.from({ length: 9 }, (_, i): P => ({ id: `p${15 + i}`, at: V(-1.5 + 1.5 * (i % 3), 1.0, -1.8 - 1.5 * Math.floor(i / 3)) })),
];
const BLUE = '#3D7BC0';

// Nó escondido = escala 0,01 (o motor não desenha o nó nem o contorno dele nesse estado).
const hiddenAt = (_id: string, p: Vec3): Vec3 => p;
const show = (id: string, a: number, b: number): Verb[] => [{ do: 'appear', node: id, at: [a, Math.max(b, a + .05)] }];
const hide = (id: string, a: number, b: number): Verb[] => [{ do: 'vanish', node: id, at: [a, b] }];

const cast: CastMember[] = [
  { id: 'ground', kind: 'mesh', position: V(0, -.1, 0), geometry: { shape: 'box', size: [200, .2, 200] }, color: '#D5E2EA' },
  { id: 'pessoa', kind: 'actor', color: '#E4572E', position: V(1.9, 0, 1.3), rotation: V(0, -.6, 0) },
  { id: 'bag', kind: 'model', assetId: 'money-bag-v1', position: V(.9, 0, 1.7), scale: V(1.4, 1.4, 1.4) },
  { id: 'laptop', kind: 'model', hidden: true, assetId: 'laptop-v1', position: hiddenAt('laptop', V(-.4, 0, 0)), scale: V(6, 6, 6) },
  ...pallets.map((p): CastMember => ({ id: p.id, kind: 'model', hidden: true, assetId: 'money-pallet-v1', position: hiddenAt(p.id, p.at) })),
  { id: 'note', kind: 'mesh', hidden: true, position: hiddenAt('note', V(-.3, 1.1, -.5)), geometry: { shape: 'box', size: [3.12, 1.4, .05] }, color: BLUE },
  { id: 'width', kind: 'mesh', hidden: true, position: hiddenAt('width', V(-.3, .22, -.2)), geometry: { shape: 'box', size: [3.12, .09, .09] }, color: '#FACC15' },
  { id: 'height', kind: 'mesh', hidden: true, position: hiddenAt('height', V(1.55, 1.1, -.2)), geometry: { shape: 'box', size: [.09, 1.4, .09] }, color: '#FACC15' },
  ...fields.map((i): CastMember => ({ id: `f${i}`, kind: 'mesh', hidden: true,
    position: hiddenAt(`f${i}`, V((i % COLS - (COLS - 1) / 2) * FW, .05, FIELD_Z + (Math.floor(i / COLS) - (ROWS - 1) / 2) * FH)),
    geometry: { shape: 'box', size: [FW, .1, FH] }, color: (i % COLS + Math.floor(i / COLS)) % 2 ? '#3FA34D' : '#55B85F' })),
  // 15,3 campos: 3 colunas x 5,1 linhas.
  { id: 'carpet', kind: 'mesh', hidden: true, position: hiddenAt('carpet', V(0, .16, FIELD_Z)), geometry: { shape: 'box', size: [COLS * FW, .12, 5.1 * FH] }, color: BLUE },
];
const stagger = (ids: string[], from: number, to: number): Verb[] =>
  ids.flatMap((id, i): Verb[] => { const w = (to - from) / ids.length; return show(id, from + w * i, Math.min(.96, from + w * i + w * 1.6)); });

export const UM_BILHAO: Direction = {
  version: 1, background: '#BFD8E6', mood: 'day', cast,
  scenes: [
    { sourceId: 's1', shot: { subjects: ['pessoa', 'bag'], azimuth: .3, endAzimuth: .08, elevation: .14, distance: 1.1 }, verbs: [
      { do: 'pose', node: 'pessoa', pose: 'head', emotion: 'puzzled', at: [0, .45] },
    ] },
    { sourceId: 's2', shot: { subjects: ['laptop', 'pessoa'], azimuth: .02, endAzimuth: -.1, elevation: .12, distance: 1.05 }, verbs: [
      ...show('laptop', 0, .22),
      { do: 'open', node: 'laptop', part: 'tela', axis: 'x', angle: -1.9, at: [.22, .65] },
      { do: 'pose', node: 'pessoa', pose: 'shrug', emotion: 'calm', at: [0, .3] },
    ] },
    { sourceId: 's3', shot: { subjects: ['p2', 'pessoa'], azimuth: .25, endAzimuth: .05, elevation: .14, distance: 1.05 }, verbs: [
      ...hide('laptop', 0, .12), ...hide('bag', 0, .12),
      ...show('p2', .2, .4),
      { do: 'pose', node: 'pessoa', pose: 'surprised', emotion: 'surprised', at: [.3, .5] },
    ] },
    { sourceId: 's4', shot: { subjects: ['p0', 'p4', 'p10', 'p14', 'pessoa'], azimuth: .5, endAzimuth: -.25, elevation: .4, distance: 1.1 }, verbs: [
      ...stagger(pallets.map((p) => p.id).filter((id) => id !== 'p2'), 0, .86),
      { do: 'pose', node: 'pessoa', pose: 'head', emotion: 'worried', at: [.2, .6] },
    ] },
    { sourceId: 's5', shot: { subjects: ['note', 'pessoa'], azimuth: .14, endAzimuth: -.05, elevation: .12, distance: 1.1 }, verbs: [
      ...pallets.flatMap((p) => hide(p.id, 0, .1)),
      ...show('note', .05, .25),
      ...show('width', .4, .55),
      ...show('height', .62, .77),
      { do: 'pose', node: 'pessoa', pose: 'rest', emotion: 'puzzled', at: [0, .3] },
      // Os campos crescem fora de quadro no fim desta cena, para a câmera da próxima já nascer enquadrada.
      ...fields.flatMap((i) => show(`f${i}`, .94, .99)),
    ] },
    { sourceId: 's6', shot: { subjects: ['f0', 'f2', 'f12', 'f14'], azimuth: .0, endAzimuth: .0, elevation: 1.05, distance: 1.2 }, verbs: [
      ...hide('note', 0, .06), ...hide('width', 0, .06), ...hide('height', 0, .06),
      ...show('carpet', .35, .8),
    ] },
    { sourceId: 's7', shot: { subjects: ['laptop', 'pessoa'], azimuth: -.12, endAzimuth: .02, elevation: .1, distance: 1.0 }, verbs: [
      ...fields.flatMap((i) => hide(`f${i}`, 0, .05)),
      ...hide('carpet', 0, .05),
      ...show('laptop', .08, .22),
      { do: 'open', node: 'laptop', part: 'tela', axis: 'x', angle: -1.9, at: [.22, .5] },
      { do: 'pose', node: 'pessoa', pose: 'shrug', emotion: 'calm', at: [.2, .5] },
    ] },
  ],
};
