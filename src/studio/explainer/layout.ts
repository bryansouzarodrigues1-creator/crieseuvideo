import {ACTOR_BOUNDS} from './editorialActor';
/**
 * Composition pass for AI drawings: keeps every shape inside the hero zone (never under the caption
 * or off-screen), pushes objects off the characters' faces and draws text/balloons last.
 * Runs at render time so old saved projects and gallery drawings are fixed too.
 */
import type {Shape} from './drawing';
import {drawingPathPoints,type DrawingPathCommand} from './drawingPath';

export const SAFE = { left: -420, right: 420, top: -290, bottom: 430 };
export type Box = { x0: number; y0: number; x1: number; y1: number };

/** Approximate extents of a shape in drawing units (centre-relative). */
export function shapeBox(s: Shape): Box {
  const z = s.size ?? 1, at = (hw: number, up: number, down: number) => ({ x0: s.x - hw * z, x1: s.x + hw * z, y0: s.y - up * z, y1: s.y + down * z });
  switch (s.type) {
    case 'circle': case 'star': { const r = s.r ?? 60; return { x0: s.x - r, x1: s.x + r, y0: s.y - r, y1: s.y + r }; }
    case 'rect': case 'ellipse': { const w = (s.w ?? 120) / 2, h = (s.h ?? 120) / 2; return { x0: s.x - w, x1: s.x + w, y0: s.y - h, y1: s.y + h }; }
    case 'poly': case 'path': case 'line': { const p = s.path ? drawingPathPoints(s.path) : s.points ?? [[s.x, s.y]]; return { x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) }; }
    case 'text': { const hw = (s.text?.length ?? 4) * 19; return at(hw, 36, 36); }
    case 'actor': return at(ACTOR_BOUNDS.right,Math.abs(ACTOR_BOUNDS.top),ACTOR_BOUNDS.bottom);
    case 'person': return at(140, 150, 195);
    case 'bust': return at(200, 175, 280);
    case 'phone': return at(150, 270, 270);
    case 'laptop': return at(335, 200, 190);
    case 'pin': return at(80, 115, 70);
    case 'scale': return at(320, 170, 160);
    case 'chart': return at(240, 190, 170);
    case 'wallet': return at(158, 116, 108);
    case 'bill': return at(118, 170, 170);
    case 'piggybank': return at(172, 125, 122);
    case 'banknote': return at(165, 90, 90);
    case 'clock': return at(145, 145, 145);
    case 'xmark': case 'check': return at(115, 115, 115);
    case 'stamp': { const hw = Math.max(80, (s.text?.length ?? 2) * 22 + 40); return at(hw, 60, 60); }
    case 'hand': return at(65, 145, 135);
    case 'dog': case 'cat': return at(190, 160, 125);
    case 'crowd': return at(350, 60, 125);
    case 'skyline': return at(385, 330, 160);
    case 'flame': return at(70, 130, 60);
    case 'car': return at(170, 90, 72);
    case 'house': return at(160, 200, 100);
    case 'tree': return at(135, 220, 100);
    case 'building': return at(90, 320, 100);
    case 'sun': return at(140, 140, 140);
    case 'bubble': { const hw = Math.max(60, (s.text?.length ?? 3) * 13 + 30); return at(hw, 60, 80); }
    case 'arrow': return at(130, 65, 65);
    default: return at(90, 80, 80);
  }
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const isBackdrop = (s: Shape) => (s.type === 'rect' || s.type === 'ellipse' || s.type === 'poly') && (() => { const b = shapeBox(s); return b.x1 - b.x0 >= 600; })();

function mapShapePath(path: Shape['path'], point: (x: number, y: number) => [number, number]) {
  return path?.map(([op, ...coords]) => {
    const result: [typeof op, ...number[]] = [op];
    for (let i = 0; i < coords.length; i += 2) result.push(...point(coords[i]!, coords[i + 1]!));
    return result as DrawingPathCommand;
  });
}
function move(s: Shape, dx: number, dy: number): Shape {
  const shift = (x: number, y: number): [number, number] => [x + dx, y + dy];
  return { ...s, x: s.x + dx, y: s.y + dy, points: s.points?.map(([x, y]) => shift(x, y)), path: mapShapePath(s.path, shift) };
}
function scaleAbout(s: Shape, k: number, cx: number, cy: number): Shape {
  const P = (x: number, y: number) => [cx + (x - cx) * k, cy + (y - cy) * k] as [number, number];
  const [x, y] = P(s.x, s.y);
  return { ...s, x, y, w: s.w && s.w * k, h: s.h && s.h * k, r: s.r && s.r * k, size: s.type === 'line' ? s.size : (s.size ?? 1) * k, points: s.points?.map(([a, b]) => P(a, b)), path: mapShapePath(s.path, P) };
}
/** Shift a shape so its box stays inside the safe zone (shrinking it if it is bigger than the zone). */
function contain(s: Shape): Shape {
  let b = shapeBox(s);
  const W = SAFE.right - SAFE.left, H = SAFE.bottom - SAFE.top;
  const k = Math.min(1, W / (b.x1 - b.x0 || 1), H / (b.y1 - b.y0 || 1));
  if (k < 1) { s = scaleAbout(s, k, s.x, s.y); b = shapeBox(s); }
  const dx = s.anim === 'drive' ? 0 : b.x0 < SAFE.left ? SAFE.left - b.x0 : b.x1 > SAFE.right ? SAFE.right - b.x1 : 0;
  const dy = b.y0 < SAFE.top ? SAFE.top - b.y0 : b.y1 > SAFE.bottom ? SAFE.bottom - b.y1 : 0;
  return dx || dy ? move(s, dx, dy) : s;
}

const area = (b: Box) => Math.max(1, b.x1 - b.x0) * Math.max(1, b.y1 - b.y0);
const isItem = (s: Shape) => !isBackdrop(s) && s.anim !== 'drive' && s.type !== 'line';
/** Most foreground objects a scene may show; extra ones were the clutter that stacked on top of each other. */
export const MAX_ITEMS = 6;

/**
 * Generic anti-collision: two foreground objects that cover a real part of each other are pushed apart along
 * the shortest axis (and shrunk if the zone is too tight). Small details placed on a much bigger object
 * (a flame on a house, a coin in a hand) are intentional and stay where the AI put them.
 */
function separate(input: Shape[], origSize: number[]): Shape[] {
  const shapes = [...input];
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i]!, b = shapes[j]!;
      if (!isItem(a) || !isItem(b)) continue;
      const A = shapeBox(a), B = shapeBox(b), small = Math.min(area(A), area(B)), big = Math.max(area(A), area(B));
      const words = a.type === 'text' || b.type === 'text' || a.type === 'bubble' || b.type === 'bubble' || a.type === 'stamp' || b.type === 'stamp';
      if (!words && small < big * 0.15) continue; // detail on a bigger object
      if (overlap(A, B) <= small * (words ? 0.02 : 0.2)) continue;
      const px = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), py = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      // the later shape always gives way: the AI lists the hero first
      const moveB = true;
      const k = moveB ? j : i, other = moveB ? A : B, me = moveB ? B : A;
      const sx = (me.x0 + me.x1) / 2 >= (other.x0 + other.x1) / 2 ? 1 : -1, sy = (me.y0 + me.y1) / 2 >= (other.y0 + other.y1) / 2 ? 1 : -1;
      let next = px <= py ? move(shapes[k]!, sx * (px + 16), 0) : move(shapes[k]!, 0, sy * (py + 16));
      next = contain(next);
      shapes[k] = next; moved = true;
    }
    if (!moved) break;
  }
  // whatever still collides (or had to shrink to a speck) is dropped: a clean frame beats a crowded one.
  // Earlier shapes win, because the AI lists the hero first.
  const kept: Shape[] = [];
  shapes.forEach((s, i) => {
    if (!isItem(s)) { kept.push(s); return; }
    const shrunk = (s.size ?? 1) / (origSize[i] ?? 1);
    if (shrunk < 0.45 || (s.type === 'text' && (s.size ?? 1) < 0.5)) return;
    const B = shapeBox(s);
    const clash = kept.some((k) => {
      if (!isItem(k)) return false;
      const A = shapeBox(k), small = Math.min(area(A), area(B)), big = Math.max(area(A), area(B));
      const words = [s, k].some((x) => x.type === 'text' || x.type === 'bubble' || x.type === 'stamp');
      if (!words && small < big * 0.15) return false;
      return overlap(A, B) > small * (words ? 0.05 : 0.25);
    });
    if (!clash) kept.push(s);
  });
  return kept;
}

export function layoutDrawing(input: Shape[]): Shape[] {
  // one short word label at most (the caption already says the line) and a bounded number of objects
  let texts = 0, items = 0;
  input = input.filter((s) => {
    if (s.type === 'text') return ++texts <= 1;
    if (isItem(s)) return ++items <= MAX_ITEMS;
    return true;
  }).map((s) => (s.type === 'text' && s.text ? { ...s, text: s.text.split(/\s+/).slice(0, 3).join(' ') } : s));
  // backdrops (floors, walls, desks) only must not climb under the caption
  let shapes = input.map((s) => {
    if (s.type === 'text') { const max = 820 / Math.max(1, (s.text?.length ?? 1) * 38); return { ...s, size: Math.min(s.size ?? 1, max, 1.6) }; }
    return s;
  });
  shapes = shapes.map((s) => {
    if (!isBackdrop(s)) return contain(s);
    const b = shapeBox(s); return b.y0 < SAFE.top ? move(s, 0, SAFE.top - b.y0) : s;
  });
  // keep faces clear: anything overlapping a character's head slides sideways
  const headOf = (p: Shape): Box => { const pb = shapeBox(p); return { x0: pb.x0 + 30, x1: pb.x1 - 30, y0: pb.y0, y1: pb.y0 + (pb.y1 - pb.y0) * 0.5 }; };
  for (let i = 0; i < shapes.length; i++) {
    let s = shapes[i]!;
    if (s.type === 'person' || s.type === 'bust' || isBackdrop(s) || s.anim === 'drive') continue;
    for (let j = 0; j < shapes.length; j++) {
      const p = shapes[j]!;
      if (p.type !== 'person' && p.type !== 'bust') continue;
      let head = headOf(p), b = shapeBox(s);
      if (overlap(head, b) <= 0) continue;
      const side = p.x <= 0 ? 1 : -1;
      s = contain(move(s, side > 0 ? head.x1 - b.x0 + 20 : head.x0 - b.x1 - 20, s.type === 'bubble' ? head.y0 - b.y1 + 40 : 0));
      b = shapeBox(s);
      // not enough room beside: the character steps the other way
      const left = side > 0 ? head.x1 - b.x0 + 20 : head.x0 - b.x1 - 20;
      if (overlap(head, b) > 0 && Math.abs(left) > 0) { shapes[j] = contain(move(p, -left, 0)); head = headOf(shapes[j]!); if (overlap(head, b) > 0) s = contain(scaleAbout(s, 0.7, s.x, s.y)); }
    }
    shapes[i] = s;
  }
  shapes = separate(shapes, input.map((s) => s.size ?? 1));
  // two characters never stand inside each other
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
    const a = shapes[i]!, b = shapes[j]!;
    if (a.type !== 'person' || b.type !== 'person') continue;
    const A = shapeBox(a), B = shapeBox(b), ov = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
    if (ov > 40) { const d = (ov - 20) / 2, sgn = a.x <= b.x ? 1 : -1; shapes[i] = contain(move(a, -sgn * d, 0)); shapes[j] = contain(move(b, sgn * d, 0)); }
  }
  // labels and speech balloons read on top of everything
  const front = (s: Shape) => s.type === 'text' || s.type === 'bubble';
  return [...shapes.filter((s) => !front(s)), ...shapes.filter(front)];
}

/** Extra room (x0, y0, x1, y1) an idle animation needs around a shape's box, in drawing units. */
const ANIM_PAD: Partial<Record<NonNullable<Shape['anim']>, [number, number, number, number]>> = {
  float: [0, 10, 0, 10], rise: [0, 80, 0, 0], fall: [0, 0, 0, 120], bounce: [0, 30, 0, 0],
  orbit: [50, 22, 50, 22], walk: [22, 5, 22, 0], shake: [4, 0, 4, 0],
};
/**
 * Union of the boxes of every foreground shape, in drawing units, including the room its animation
 * needs (backdrops such as floors/walls and vehicles driving through are excluded). The renderer scales
 * the whole drawing so this box fits the hero zone, which keeps the artwork clear of the caption band.
 */
export function foregroundExtent(shapes: Shape[],authored=false): Box | null {
  let ext: Box | null = null;
  for (const s of shapes) {
    if (!authored && (isBackdrop(s) || s.anim === 'drive') && !s.motion?.length) continue;
    let b = shapeBox(s);
    const [px0, py0, px1, py1] = (s.anim && ANIM_PAD[s.anim]) || [0, 0, 0, 0];
    b = { x0: b.x0 - px0, y0: b.y0 - py0, x1: b.x1 + px1, y1: b.y1 + py1 };
    const grow = s.anim === 'zoom' ? 1.5 : s.anim === 'pulse' ? 1.07 : 1; // box scales about its own centre
    const spins = s.anim === 'spin' || !!s.rot; // a rotating box needs its circumscribed square
    if (grow !== 1 || spins) {
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const half = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 * grow * (spins ? 1.42 : 1);
      const hw = spins ? half : (b.x1 - b.x0) / 2 * grow, hh = spins ? half : (b.y1 - b.y0) / 2 * grow;
      b = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
    }
    // Conservative swept bounds: all interpolated positions/scales lie within
    // the component-wise extrema, and rotation is bounded by a circumscribed radius.
    if(authored&&s.motion?.length&&s.anim==='none'&&!s.rot&&s.motion.every(p=>p.rotation===0)&&!['stamp','xmark','check'].includes(s.type)){
      // Translation + nonrotating uniform scale are affine in the same eased
      // interpolation parameter. Each box corner therefore reaches its extrema
      // at the keys, even for a polygon whose pivot is far from its centre.
      const base=b;
      for(const p of s.motion){
        const x0=s.x+(base.x0-s.x)*p.scale+p.dx,x1=s.x+(base.x1-s.x)*p.scale+p.dx;
        const y0=s.y+(base.y0-s.y)*p.scale+p.dy,y1=s.y+(base.y1-s.y)*p.scale+p.dy;
        b={x0:Math.min(b.x0,x0),x1:Math.max(b.x1,x1),y0:Math.min(b.y0,y0),y1:Math.max(b.y1,y1)};
      }
    }else if(s.motion?.length){
      const radius=Math.hypot(Math.max(Math.abs(b.x0-s.x),Math.abs(b.x1-s.x)),
        Math.max(Math.abs(b.y0-s.y),Math.abs(b.y1-s.y)));
      for(const pose of s.motion){
        const x=s.x+pose.dx,y=s.y+pose.dy,rr=radius*Math.max(1,pose.scale);
        b={x0:Math.min(b.x0,x-rr),y0:Math.min(b.y0,y-rr),
          x1:Math.max(b.x1,x+rr),y1:Math.max(b.y1,y+rr)};
      }
    }
    if(s.depth==='front'||s.depth==='back'){
      b={...b,x0:b.x0-32,x1:b.x1+32};
    }
    ext = ext ? { x0: Math.min(ext.x0, b.x0), y0: Math.min(ext.y0, b.y0), x1: Math.max(ext.x1, b.x1), y1: Math.max(ext.y1, b.y1) } : b;
  }
  return ext;
}

const cache = new WeakMap<Shape[], Shape[]>();
export const laidOut = (shapes: Shape[]) => { let v = cache.get(shapes); if (!v) { v = layoutDrawing(shapes); cache.set(shapes, v); } return v; };
