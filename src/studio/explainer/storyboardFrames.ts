import { storyboardSpans } from './editorialStoryboard';
import type { ExplainerPlan } from './plan';
import { drawExplainerFrame } from './render';

function renderStoryboardFrames(plan: ExplainerPlan, positions: readonly number[]): string[] {
  const scene=plan.scenes[0];
  if (plan.scenes.length!==1 || !scene?.shots?.length) throw Error('A revisão precisa de uma cena com tomadas.');
  const spans=storyboardSpans(scene);
  const frame=document.createElement('canvas');
  frame.width=plan.aspect==='9:16'?216:384;
  frame.height=plan.aspect==='9:16'?384:216;
  const sheet=document.createElement('canvas');
  sheet.width=frame.width*positions.length;
  sheet.height=frame.height;
  const image=frame.getContext('2d'), output=sheet.getContext('2d');
  if(!image||!output)throw Error('Canvas indisponível para revisar as tomadas.');
  try{
    return spans.map(({start,end})=>{
      for(const [index,fraction] of positions.entries()){
        drawExplainerFrame(image,plan,start+(end-start)*fraction,'art');
        output.drawImage(frame,frame.width*index,0);
      }
      return sheet.toDataURL('image/jpeg',.76).split(',')[1]!;
    });
  }finally{
    frame.width=sheet.width=1;
  }
}

/** One pair of rendered frames per shot, in playback order and without overlay. */
export function storyboardFramePairs(plan: ExplainerPlan) {
  return renderStoryboardFrames(plan,[.15,.85]);
}

/** One static, caption-free illustration per shot to review before adding motion. */
export function storyboardArtworkFrames(plan: ExplainerPlan) {
  return renderStoryboardFrames(plan,[.5]);
}
