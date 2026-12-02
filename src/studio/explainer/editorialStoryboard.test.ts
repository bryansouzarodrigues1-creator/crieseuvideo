import {describe,it,expect} from 'vitest';
import {validateStoryboard,storyboardPrompt,compileStoryboardPrompt,qualityGate} from './editorialStoryboard';
const script='O quarto aquece. O aparelho liga. O ar esfria.';
const fixture={location:'Quarto',subject:'Ar-condicionado',composition:'Ambiente e aparelho em perspectiva',beats:[{start:0,end:1,narration:'O quarto aquece.',action:'Mostra o calor'},{start:1,end:2,end_unused:0,narration:'O aparelho liga.',action:'Aciona o aparelho'},{start:2,end:4,narration:'O ar esfria.',action:'Mostra fluxo frio'}]};
describe('two-stage editorial storyboard',()=>{
 it('requires exact narration, full clock and distinct events',()=>{
  const ok=validateStoryboard(fixture,script);
  expect(ok.beats).toHaveLength(3);expect(ok.beats[2].end).toBe(4);
  expect(()=>validateStoryboard({...fixture,beats:fixture.beats.map((b,i)=>i===1?{...b,start:1.5}:b)},script)).toThrow();
  expect(()=>validateStoryboard(fixture,script+' Outro.')).toThrow();
  expect(()=>validateStoryboard({...fixture,beats:fixture.beats.map(b=>({...b,action:'same'}))},script)).toThrow();
 });
 it('distinguishes the two coordinate systems and includes the storyboard',()=>{
  const p=compileStoryboardPrompt('existing engine guide',validateStoryboard(fixture,script));
  expect(p).toContain('CANTO SUPERIOR ESQUERDO');expect(p).toContain('origem CENTRAL');expect(p).toContain('Aciona o aparelho');
  expect(storyboardPrompt(script)).toContain('sem coordenadas');
 });
 it('rejects the prior little_motion failure rather than treating it as success',()=>{
  expect(qualityGate([{scene:3,code:'little_motion',message:'low motion'}]).passed).toBe(false);
  expect(qualityGate([{scene:4,code:'repeated_background',message:'possible continuity'}]).passed).toBe(true);
  expect(qualityGate([]).requiresHumanArtReview).toBe(true);
 });
});
