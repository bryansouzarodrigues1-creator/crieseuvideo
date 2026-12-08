/** A small transparent audit of the Gemini-authored Motion 2D direction.
 * Tracks that declare keys but never change the pose do NOT count as animation.
 */
import type { ExplainerPlan } from './plan';
import type { Shape } from './drawing';
import type { EditorialGroup } from './editorialGroups';
import { shapeBox } from './layout';
import type { ShapeMotionKey } from './shapeMotion';

export function hasDirectedMotion(motion: ShapeMotionKey[] | undefined): boolean {
  if(!motion || motion.length<2)return false;
  const first=motion[0]!;
  return motion.some(key=>
    key.dx!==first.dx || key.dy!==first.dy ||
    key.rotation!==first.rotation || key.scale!==first.scale ||
    key.opacity!==first.opacity);
}

export function motionAudit(plan: ExplainerPlan) {
  let directedScenes=0,directedObjects=0,allObjects=0;
  for(const scene of plan.scenes){
    const objects=scene.drawing||[];
    allObjects+=objects.length;
    const animated=objects.filter(s=>hasDirectedMotion(s.motion)||scene.groups?.some(g=>g.id===s.group&&hasDirectedMotion(g.motion))).length;
    directedObjects+=animated;
    if(animated>0)directedScenes++;
  }
  return {
    totalScenes:plan.scenes.length,
    directedScenes,
    directedObjects,
    allObjects,
    coverage:plan.scenes.length ? directedScenes/plan.scenes.length : 0,
  };
}


function visibleChange(motion: ShapeMotionKey[] | undefined, area: number, rotates: boolean) {
  if (!motion || motion.length < 2 || !motion.some(({scale, opacity}) => area * scale ** 2 * opacity >= 2200)) return false;
  const first = motion[0];
  return motion.some((pose) =>
    Math.hypot(pose.dx - first.dx, pose.dy - first.dy) >= 45 ||
    Math.abs(pose.scale - first.scale) >= 0.32 ||
    Math.abs(pose.opacity - first.opacity) >= 0.6 ||
    (rotates && Math.abs(pose.rotation - first.rotation) >= 24),
  );
}

export function hasReadableEditorialAction(shapes: readonly Shape[], groups: readonly EditorialGroup[]) {
  const areas = shapes.map((shape) => {
    const box = shapeBox(shape);
    return shape.type === 'text' ? 0 : (box.x1 - box.x0) * (box.y1 - box.y0);
  });
  return shapes.some((shape, index) =>
    visibleChange(shape.motion, areas[index], shape.type !== 'circle') ||
    (shape.actor && ['wave', 'walk', 'talk'].includes(shape.actor.action) && areas[index] >= 2200),
  ) || groups.some((group) => visibleChange(
    group.motion,
    areas.reduce((total, area, index) => total + (shapes[index].group === group.id ? area : 0), 0),
    shapes.some((shape) => shape.group === group.id && shape.type !== 'circle'),
  ));
}
