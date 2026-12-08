import type { Rect } from './safeZone';

/** Fixed authored coordinates prevent the automatic fit from cancelling moves. */
export type EditorialFraming={x:number;y:number;zoom:number};
export function normalizeEditorialFraming(value:unknown):EditorialFraming|undefined{
 if(!value||typeof value!=='object')return;
 const v=value as Record<string,unknown>;
 const valid=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 if(!valid(v.x,-240,240)||!valid(v.y,-320,320)||!valid(v.zoom,.5,1.5))return;
 return {x:v.x,y:v.y,zoom:v.zoom};
}
export function fixedEditorialPose(frame:EditorialFraming,zone:{x0:number;y0:number;x1:number;y1:number},u:number){
 const scale=Math.min((zone.x1-zone.x0)/(840*u),(zone.y1-zone.y0)/(720*u))*frame.zoom;
 return {scale,x:(zone.x0+zone.x1)/2+frame.x*u*scale,y:(zone.y0+zone.y1)/2-70*u*scale+frame.y*u*scale};
}

/** Full-frame authored world: one uniform unit for every layer and object.
 * Long edge is 1120 design units; the short edge follows the output aspect.
 * Environment can bleed off-screen; captions remain in their own screen space.
 */
export function immersiveStagePose(w:number,h:number){
 const unit=Math.max(w,h)/1120;
 return {x:w/2,y:h/2,unit,halfWidth:w/(2*unit),halfHeight:h/(2*unit)};
}


export type EditorialCameraCut = { time: number; x: number; y: number; zoom: number };

/** Camera cuts use the same 0–4 action clock as the artwork.
 * x/y name the point of interest in drawing coordinates. */
export function normalizeEditorialCuts(value: unknown): EditorialCameraCut[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > 3) return;
  const cuts: EditorialCameraCut[] = [];
  const inRange = (v: unknown, low: number, high: number): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high;
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') return;
    const previous = cuts.at(-1);
    if (!inRange(raw.time, previous ? previous.time + 0.8 : 0, previous ? 3.3 : 0) ||
        !inRange(raw.x, -420, 420) || !inRange(raw.y, -290, 430) || !inRange(raw.zoom, 0.85, 2.2)) return;
    // A new timestamp with essentially the same angle won't change the shot.
    if (previous && Math.hypot(raw.x - previous.x, raw.y - previous.y) < 45 &&
        Math.abs(raw.zoom - previous.zoom) < 0.22) return;
    cuts.push({ time: raw.time, x: raw.x, y: raw.y, zoom: raw.zoom });
  }
  return cuts;
}

export function editorialCutPose(
  cuts: readonly EditorialCameraCut[], time: number, zone: Rect, unit: number, fittedScale: number,
) {
  let shot = cuts[0];
  for (const cut of cuts) if (cut.time <= time) shot = cut;
  const scale = fittedScale * shot.zoom;
  return {
    scale,
    x: (zone.x0 + zone.x1) / 2 - shot.x * unit * scale,
    y: (zone.y0 + zone.y1) / 2 - shot.y * unit * scale,
  };
}
