import type {ExplainerPlan} from './plan';
/** Scene boundaries measured from actual synthesized clips, not word-weight estimates.
 * Clips must be decoded by the same AudioContext and supplied in scene order. */
export function fitToSceneAudio(plan:ExplainerPlan,durations:readonly number[]):ExplainerPlan{
 if(!plan.scenes.length||durations.length!==plan.scenes.length||durations.some(d=>!Number.isFinite(d)||d<=0))throw Error('Uma duração de voz válida por cena é necessária.');
 const track=durations.reduce((a,b)=>a+b,0);
 if(!Number.isFinite(track)||track+.35>120)throw Error('Narração excede a duração de exportação.');
 return {...plan,track,scenes:plan.scenes.map((s,i)=>({...s,voice:{duration:durations[i]!,start:0,end:durations[i]!,continuousTrack:true as const}}))};
}
export function assembleEditorialNarration(plan:ExplainerPlan,clips:readonly AudioBuffer[],context:BaseAudioContext){
 const timed=fitToSceneAudio(plan,clips.map(c=>c.duration));
 const rate=clips[0]!.sampleRate,channels=clips[0]!.numberOfChannels;
 if(clips.some(c=>c.sampleRate!==rate||c.numberOfChannels!==channels||!Number.isSafeInteger(c.length)||c.length<1))throw Error('Clipes de voz incompatíveis.');
 const total=clips.reduce((a,c)=>a+c.length,0);
 const track=context.createBuffer(channels,total,rate);
 let at=0;
 for(const c of clips){
  for(let ch=0;ch<channels;ch++)track.copyToChannel(c.getChannelData(ch),ch,at);
  at+=c.length;
 }
 return {plan:timed,track};
}
