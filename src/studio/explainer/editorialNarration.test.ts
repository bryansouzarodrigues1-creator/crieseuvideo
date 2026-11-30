import {describe,it,expect} from 'vitest';
import {buildFallbackPlan,sceneStart,totalDuration,wordTimings} from './plan';
import {fitToSceneAudio,assembleEditorialNarration} from './editorialNarration';
describe('measured editorial scene narration',()=>{
 const base=buildFallbackPlan('Primeira fala. Segunda fala mais longa. Terceira.');
 it('uses measured clip durations rather than estimated word weights',()=>{
  const p=fitToSceneAudio(base,[2.1,5.7,1.2]);
  expect(sceneStart(p,1)).toBeCloseTo(2.1,9);
  expect(sceneStart(p,2)).toBeCloseTo(7.8,9);
  expect(totalDuration(p)).toBeCloseTo(9,9);
  expect(wordTimings(p.scenes[1]!).at(-1)!.end).toBeCloseTo(5.7,9);
  expect(base.track).toBeUndefined();
 });
 it('rejects mismatched or invalid audio',()=>{
  for(const d of [[2,3],[2,0,3],[2,NaN,3],[40,40,40]])expect(()=>fitToSceneAudio(base,d)).toThrow();
 });
 it('copies every sample in order, including unequal clip lengths',()=>{
  const clip=(data:number[])=>({duration:data.length/24000,length:data.length,sampleRate:24000,numberOfChannels:1,getChannelData:()=>Float32Array.from(data)}) as unknown as AudioBuffer;
  const samples=new Float32Array(6);
  const output={duration:6/24000,copyToChannel:(v:Float32Array,_ch:number,at:number)=>samples.set(v,at)} as unknown as AudioBuffer;
  const context={createBuffer:(ch:number,n:number,rate:number)=>{expect([ch,n,rate]).toEqual([1,6,24000]);return output;}} as unknown as BaseAudioContext;
  const result=assembleEditorialNarration(base,[clip([1,2]),clip([3]),clip([4,5,6])],context);
  expect(Array.from(samples)).toEqual([1,2,3,4,5,6]);
  expect(totalDuration(result.plan)).toBeCloseTo(6/24000,9);
 });
});
