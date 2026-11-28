/**
 * Trusted, application-owned asset registry.
 *
 * Gemini/Claude scene JSON may refer to IDs, never fetch arbitrary URLs.
 * Production registration of new fal outputs requires explicit user approval,
 * private storage, ownership/license review and server-side limits.
 */
export interface ApprovedModelInfo { url: string; bytes: number; source: string; licensing: string; display: string; /** Real vertex count when known; otherwise the compiler assumes a conservative default. */ vertices?: number;
  /** The stage has no environment map, so strongly metallic GLB materials render almost black; cap them on import. */ maxMetalness?: number;
  /** Authoring facts for direction writers (human or LLM). Only models that have it are offered to the AI. */
  catalogue?: ModelCatalogue }

/** Rotatable inner node of a GLB, with the axis/angle convention verified in modelParts.test.ts. */
export interface ModelPartInfo {
  name: string; kind: 'door' | 'wheel' | 'dial' | 'lid' | 'limb'; axis: 'x' | 'y' | 'z';
  /** Angle (rad) that opens a door, or the default for the part. */
  openAngle?: number; note: string;
}
export interface ModelCatalogue {
  /** Unscaled width (x) × height (y) × depth (z) in metres. */
  size: [number, number, number]; origin: string; description: string;
  parts?: ModelPartInfo[];
  /** Vehicles: wheel radius (m). Forward is local +Z; the compiler rolls the wheels by distance / radius. */
  wheelRadius?: number;
  /** Upright discs that can roll along +X: radius and centre height above the node origin (unscaled). */
  roll?: { radius: number; centerY: number };
  /** Height (y, unscaled) of the floor inside an enclosure, for placing small models inside. */
  interiorFloorY?: number;
  /** The model has a face that matters (door, symbol) on local +Z: it must face the camera in every shot where it is a subject. */
  front?: boolean;
}
export const APPROVED_MODELS: Readonly<Record<string, ApprovedModelInfo>> = Object.freeze({
  'expressive-robot-v1': {
    url: '/__l5e/assets-v1/9878ecc5-49b2-4d40-92d0-0116735797d1/expressive-robot.glb',
    bytes: 463988,
    source: 'existing-lovable-upload',
    licensing: 'pending-owner-review',
    display: 'Robô expressivo (upload existente)',
  },
  'money-pallet-v1': {
    url: '/models/pilha_notas_100.glb',
    vertices: 3528, // measured from the audited file; used by the scene geometry budget
    bytes: 108592,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_dinheiro.py)',
    display: 'Pallet de notas (1,2 × 1,0 × 1,2 m)',
    catalogue: { size: [1.2, 1.0, 1.2], origin: 'centro da base', description: 'Pallet com 24 fardos de notas de 100 e uma cinta. Sem peças móveis.' },
  },
  'armored-truck-v1': {
    url: '/models/caminhao_blindado.glb',
    vertices: 3888, // measured from the audited file; used by the scene geometry budget
    bytes: 115344,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_dinheiro.py)',
    display: 'Caminhão blindado (porta_traseira, roda_1..6)',
    catalogue: { size: [2.4, 2.6, 6.0], origin: 'centro da base; a frente (cabine) aponta para +Z', description: 'Caminhão blindado com cabine, carroceria e porta traseira.', wheelRadius: 0.42,
      parts: [
        { name: 'porta_traseira', kind: 'door', axis: 'y', openAngle: 2.09, note: 'abre para −Z (atrás) com +Y; 0 = fechada, 2,09 = aberta (~120°)' },
        ...[1, 2, 3, 4, 5, 6].map((i): ModelPartInfo => ({ name: 'roda_' + i, kind: 'wheel', axis: 'x', note: '+X gira a roda para a frente (+Z)' })),
      ] },
  },
  'giant-safe-v1': {
    url: '/models/cofre_gigante.glb',
    maxMetalness: 0.4,
    vertices: 3288, // measured from the audited file; used by the scene geometry budget
    bytes: 91164,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_dinheiro.py)',
    display: 'Cofre gigante (porta, volante; piso interno y=0,28)',
    catalogue: { size: [1.94, 2.0, 1.54], origin: 'centro da base; a porta fica na face +Z', description: 'Cofre de aço com porta de dobradiça e volante.', interiorFloorY: 0.28, front: true,
      parts: [
        { name: 'porta', kind: 'door', axis: 'y', openAngle: 2.0, note: 'abre para +Z (para a câmera) com +Y; 0 = fechada, 2,0 = aberta (~115°)' },
        { name: 'volante', kind: 'dial', axis: 'z', note: 'volante da porta; gira em Z' },
      ] },
  },
  'money-bag-v1': {
    url: '/models/saco_dinheiro.glb',
    vertices: 2064, // measured from the audited file; used by the scene geometry budget
    bytes: 56316,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_dinheiro.py)',
    display: 'Saco de dinheiro',
    catalogue: { size: [0.4, 0.5, 0.36], origin: 'centro da base', description: 'Saco de dinheiro amarrado com símbolo de cifrão na frente (+Z).' },
  },
  'giant-coin-v1': {
    url: '/models/moeda_grande.glb',
    maxMetalness: 0.25,
    vertices: 3168, // measured from the audited file; used by the scene geometry budget
    bytes: 84720,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_dinheiro.py)',
    display: 'Moeda grande de pé',
    catalogue: { size: [1.0, 1.0, 0.12], origin: 'centro da base; a face com o símbolo aponta para +Z', description: 'Moeda grande em pé com cifrão nas duas faces.', roll: { radius: 0.5, centerY: 0.5 } },
  },
  'sedan-car-v1': {
    url: '/models/carro_sedan.glb',
    vertices: 2772, // measured from the audited file; used by the scene geometry budget
    bytes: 82688,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Carro sedan (porta_motorista, roda_1..4)',
    catalogue: { size: [1.93, 1.5, 4.44], origin: 'centro da base; a frente do carro aponta para +Z', description: 'Carro sedan vermelho de quatro portas simples, com faróis, vidros e quatro rodas.', wheelRadius: 0.33,
      parts: [
        { name: 'porta_motorista', kind: 'door', axis: 'y', openAngle: -1.1, note: 'porta do lado +X, dobradiça na frente; abre para fora com −Y; 0 = fechada, −1,1 = aberta (~63°)' },
        ...[1, 2, 3, 4].map((i): ModelPartInfo => ({ name: 'roda_' + i, kind: 'wheel', axis: 'x', note: '+X gira a roda para a frente (+Z)' })),
      ] },
  },
  'bank-building-v1': {
    url: '/models/predio_banco.glb',
    vertices: 1776, // measured from the audited file; used by the scene geometry budget
    bytes: 52560,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Prédio de banco (porta; entrada em +Z)',
    catalogue: { size: [8.0, 5.0, 6.0], origin: 'centro da base; a fachada com colunas e a porta de entrada ficam na face +Z', description: 'Prédio de banco neoclássico com colunas, frontão, janelas e porta de entrada.', front: true,
      parts: [
        { name: 'porta', kind: 'door', axis: 'y', openAngle: 1.5, note: 'porta de entrada na face +Z; abre para dentro com +Y; 0 = fechada, 1,5 = aberta (~86°)' },
      ] },
  },
  'laptop-v1': {
    url: '/models/notebook.glb',
    vertices: 2616, // measured from the audited file; used by the scene geometry budget
    bytes: 74560,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Notebook (tela)',
    catalogue: { size: [0.34, 0.03, 0.24], origin: 'centro da base; o teclado fica voltado para +Z e a tela dobra sobre o teclado', description: 'Notebook cinza com teclado e uma tela azul com gráfico de barras; nasce fechado.', front: true,
      parts: [
        { name: 'tela', kind: 'lid', axis: 'x', openAngle: -1.9, note: 'dobradiça atrás; 0 = fechada (deitada sobre o teclado), −1,9 = aberta (~109°), de frente para +Z' },
      ] },
  },
  'rocket-v1': {
    url: '/models/foguete.glb',
    vertices: 1164, // measured from the audited file; used by the scene geometry budget
    bytes: 34968,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Foguete (em pé, 6 m)',
    catalogue: { size: [1.24, 6.0, 1.24], origin: 'centro da base; o foguete fica em pé ao longo de +Y, com a chama na base', description: 'Foguete vermelho e branco com janela, quatro aletas e chama; sem peças móveis (use move/turn).' },
  },
  'cardboard-box-v1': {
    url: '/models/caixa_papelao.glb',
    vertices: 540, // measured from the audited file; used by the scene geometry budget
    bytes: 18976,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Caixa de papelão (aba_esq, aba_dir; piso interno y=0,03)',
    catalogue: { size: [0.6, 0.45, 0.45], origin: 'centro da base; a etiqueta fica na face +Z', description: 'Caixa de papelão aberta por cima com duas abas e etiqueta branca. Cabe um objeto pequeno dentro.', interiorFloorY: 0.03,
      parts: [
        { name: 'aba_esq', kind: 'lid', axis: 'z', openAngle: 1.2, note: 'aba do lado −X; 0 = fechada, +1,2 = aberta para fora' },
        { name: 'aba_dir', kind: 'lid', axis: 'z', openAngle: -1.2, note: 'aba do lado +X; 0 = fechada, −1,2 = aberta para fora' },
      ] },
  },
  'dog-v1': {
    url: '/models/cachorro.glb',
    vertices: 960, // measured from the audited file; used by the scene geometry budget
    bytes: 35984,
    source: 'gemini-procedural-script',
    licensing: 'owner-generated (scripts/glb/gerar_pack_cotidiano.py)',
    display: 'Cachorro (perna_1..4, rabo)',
    catalogue: { size: [0.34, 0.64, 0.95], origin: 'centro da base; a cabeça aponta para +Z', description: 'Cachorro caramelo de blocos com orelhas, coleira e quatro patas; para andar use drive (ele anda para a frente) e balance as patas com rotatePart.',
      parts: [
        ...[1, 2, 3, 4].map((i): ModelPartInfo => ({ name: 'perna_' + i, kind: 'limb', axis: 'x', note: 'pivô no quadril; +X leva a pata para trás (−Z), −X para a frente; alterne pernas opostas (1 e 4 contra 2 e 3) para trotar' })),
        { name: 'rabo', kind: 'limb', axis: 'y', note: 'balança de lado em Y (±0,6)' },
      ] },
  },
});

export type ApprovedModelId = 'expressive-robot-v1' | 'money-pallet-v1' | 'armored-truck-v1' | 'giant-safe-v1' | 'money-bag-v1' | 'giant-coin-v1' | 'sedan-car-v1' | 'bank-building-v1' | 'laptop-v1' | 'rocket-v1' | 'cardboard-box-v1' | 'dog-v1';
export const approvedModelIds = Object.keys(APPROVED_MODELS) as ApprovedModelId[];

export function approvedModel(id: unknown): ApprovedModelInfo | undefined {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(APPROVED_MODELS, id)
    ? APPROVED_MODELS[id] : undefined;
}
