import { storyboardSpans } from './editorialStoryboard';
import type { ExplainerPlan } from './plan';
import { drawExplainerFrame } from './render';

/** One pair of rendered frames per shot, in playback order and without overlay. */
export function storyboardFramePairs(plan: ExplainerPlan): string[] {
  const spans = storyboardSpans(plan.scenes[0]!);
  if (plan.scenes.length !== 1 || !spans.length) throw Error('A revisão precisa de uma cena com tomadas.');
  const frame = document.createElement('canvas');
  frame.width = plan.aspect === '9:16' ? 216 : 384;
  frame.height = plan.aspect === '9:16' ? 384 : 216;
  const pair = document.createElement('canvas');
  pair.width = frame.width * 2;
  pair.height = frame.height;
  const image = frame.getContext('2d'), sheet = pair.getContext('2d');
  if (!image || !sheet) throw Error('Canvas indisponível para revisar as tomadas.');
  try {
    return spans.map(({start,end}) => {
      for (const [index,fraction] of [.15,.85].entries()) {
        drawExplainerFrame(image, plan, start+(end-start)*fraction, 'art');
        sheet.drawImage(frame, frame.width*index, 0);
      }
      return pair.toDataURL('image/jpeg',.76).split(',')[1]!;
    });
  } finally {
    frame.width = pair.width = 1;
  }
}
