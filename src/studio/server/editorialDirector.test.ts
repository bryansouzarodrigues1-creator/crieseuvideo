import {describe,it,expect,vi} from 'vitest';
import {directEditorialPlan} from './editorialDirector';
const script='O ar entra quente. O aparelho remove calor.';
const scene=(text:string)=>({text,visual:'custom',composition:'authored',mood:'neutral',palette:'teal',backdrop:{top:'#123456',bottom:'#654321',elements:[]},drawing:[{type:'rect',x:0,y:0,w:400,h:100,color:'#EEEEEE'},{type:'circle',x:50,y:50,r:30,color:'#AAAAAA'}]});
const answer=(value:unknown)=>({text:JSON.stringify(value),problem:'invalid_response' as const,model:'gemini-3.6-flash',thinkingLevel:'high' as const});
describe('shared production editorial director',()=>{
 it('makes exactly one call and preserves every narrated word and custom art',async()=>{
  const provider=vi.fn(async(_prompt:string)=>answer({scenes:[scene('O ar entra quente.'),scene('O aparelho remove calor.')]}));
  const res=await directEditorialPlan({mode:'creative',gallery:[{id:'private',name:'SHOULD_NOT_APPEAR',drawing:[]}]},script,'9:16',true,provider);
  expect(res.status).toBe(200);expect(provider).toHaveBeenCalledTimes(1);
  expect(provider.mock.calls[0][0]).not.toContain('SHOULD_NOT_APPEAR');
  const data=await res.json();expect(data.plan.engine).toBe('2.5d');expect(data.plan.scenes.map((s:any)=>s.text).join(' ')).toBe(script);
  expect(data.plan.scenes.every((s:any)=>s.composition==='authored')).toBe(true);
 });
 it('rejects altered scripts and incomplete art without retry or substitute',async()=>{
  for(const [raw,code] of [[{scenes:[scene('Texto diferente.')]},'invalid_plan'],[{scenes:[{...scene(script),drawing:[]}]},'invalid_original_art']] as const){
   const provider=vi.fn(async()=>answer(raw));const res=await directEditorialPlan({},script,'9:16',false,provider);
   expect(res.status).toBe(502);expect((await res.json()).code).toBe(code);expect(provider).toHaveBeenCalledTimes(1);
  }
 });
 it('reports exhausted quota, never generating a fake video',async()=>{
  const provider=vi.fn(async()=>({...answer({}),text:null,problem:'quota' as const}));
  const res=await directEditorialPlan({},script,'9:16',true,provider);
  expect(res.status).toBe(503);expect(provider).toHaveBeenCalledTimes(1);expect((await res.json()).plan).toBeUndefined();
 });
});
describe('adaptive editorial art direction',()=>{
 it('keeps visual brief separate from spoken text and resolves automatic documentary',async()=>{
  const brief='Documentário histórico, mapa animado e câmera lenta.';
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'documentary',styleSummary:'Reconstruções e mapas',scenes:[scene('O ar entra quente.'),scene('O aparelho remove calor.')]}));
  const res=await directEditorialPlan({direction:{style:'auto',brief}},script,'9:16',true,provider);
  expect(res.status).toBe(200);expect(provider.mock.calls[0][0]).toContain(brief);
  const data=await res.json();
  expect(data.plan.styleResolved).toBe('documentary');
  expect(data.plan.direction).toEqual({style:'auto',brief});
  expect(data.plan.scenes.map((s:any)=>s.text).join(' ')).toBe(script);
  expect(provider).toHaveBeenCalledTimes(1);
 });
 it('honors an explicit documentary preference and rejects narration contamination',async()=>{
  const direction={style:'documentary',brief:'Cores sóbrias'};
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'advertising',scenes:[scene(script)]}));
  const res=await directEditorialPlan({direction},script,'9:16',false,provider);
  expect(res.status).toBe(200);expect((await res.json()).plan.styleResolved).toBe('documentary');
  expect(provider.mock.calls[0][0]).toContain('Documentário: reconstrução visual concreta');
  const invalid=await directEditorialPlan({direction},script,'9:16',false,async()=>answer({scenes:[scene(script+' Cores sóbrias')]}));
  expect(invalid.status).toBe(502);
 });
});

describe('compact creative contract',()=>{
 it('does not mix contradictory gallery rules with authored geometry',async()=>{
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'documentary',scenes:[scene(script)]}));
  const res=await directEditorialPlan({direction:{style:'documentary',brief:'Reconstrução cinematográfica'}},script,'9:16',true,provider);
  expect(res.status).toBe(200);
  const prompt=provider.mock.calls[0][0];
  expect(prompt).toContain('Sobreposição intencional permitida');
  expect(prompt).not.toContain('Objetos NUNCA se sobrepõem');
  expect(prompt).not.toContain('no máximo 6 objetos');
  expect(prompt).toContain('Reconstrução cinematográfica');
  expect(prompt).not.toContain('grip:');
  expect(prompt.length).toBeLessThan(3000);
 });
});

describe('immersive authored 2.5D stage',()=>{
 it('preserves opt-in stage and describes the actual canvas dimensions',async()=>{
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'documentary',scenes:[{...scene(script),stage:'immersive'}]}));
  const res=await directEditorialPlan({},script,'9:16',true,provider);
  expect(res.status).toBe(200);
  expect((await res.json()).plan.scenes[0].stage).toBe('immersive');
  expect(provider.mock.calls[0][0]).toContain('x -315..315, y -560..560');
  const wide=await directEditorialPlan({},script,'16:9',true,provider);
  expect(wide.status).toBe(200);
  expect(provider.mock.calls[1][0]).toContain('x -560..560, y -315..315');
 });
 it('rejects contradictory camera framing',async()=>{
  const res=await directEditorialPlan({},script,'9:16',true,async()=>answer({scenes:[{...scene(script),stage:'immersive',framing:{x:0,y:0,zoom:1}}]}));
  expect(res.status).toBe(502);
  expect((await res.json()).code).toBe('invalid_stage');
 });
});

describe('focused production direction',()=>{
 it('includes character interaction only for relevant requests and preserves exact script',async()=>{
  const text='O funcionário pega uma caixa e entrega ao chefe.';
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'story',scenes:[scene(text)]}));
  const res=await directEditorialPlan({direction:{style:'story',brief:'Dois personagens em uma oficina'}},text,'9:16',true,provider);
  expect(res.status).toBe(200);
  const prompt=provider.mock.calls[0][0];
  expect(prompt).toContain('attachment:');expect(prompt).toContain('grip:');expect(prompt).toContain('type:"actor"');
  expect(prompt).toContain(text);expect(prompt.length).toBeLessThan(4000);
  expect(provider).toHaveBeenCalledTimes(1);
 });
});

describe('one-scene production clock',()=>{
 it('also rejects multiple scenes for a single-scene 2D request',async()=>{
  const provider=vi.fn(async()=>answer({scenes:[scene('O ar entra quente.'),scene('O aparelho remove calor.')]}));
  const res=await directEditorialPlan({continuity:{sceneMode:'single'}},script,'9:16',false,provider);
  expect(res.status).toBe(502);expect((await res.json()).code).toBe('invalid_scene_count');
  expect(provider).toHaveBeenCalledTimes(1);
 });
 it('requires one scene, preserves literal narration and normalizes the action clock',async()=>{
  const provider=vi.fn(async(_prompt:string)=>answer({styleResolved:'documentary',scenes:[scene(script)]}));
  const body={continuity:{sceneMode:'single'},direction:{style:'documentary'}};
  const res=await directEditorialPlan(body,script,'9:16',true,provider);
  expect(res.status).toBe(200);
  expect((await res.json()).plan.scenes[0].actionDuration).toBe(4);
  expect(provider.mock.calls[0][0]).toContain('EXATAMENTE uma cena');
  const multi=await directEditorialPlan(body,script,'9:16',true,async()=>answer({scenes:[scene('O ar entra quente.'),scene('O aparelho remove calor.')]}));
  expect((await multi.json()).code).toBe('invalid_scene_count');
  const long=scene(script);
  const invalid=await directEditorialPlan(body,script,'9:16',true,async()=>answer({scenes:[{...long,drawing:[...long.drawing,{type:'circle',r:10,motion:[{time:0},{time:5,dx:10}]}]}]}));
  expect((await invalid.json()).code).toBe('invalid_action_clock');
 });
});

describe('automatic 2D direction through the customer route', () => {
  const body = { continuity: { sceneMode: 'single' } };
  const cameraCuts = [
    { time: 0, x: 0, y: 40, zoom: 1 },
    { time: 2.3, x: 110, y: 40, zoom: 1.45 },
  ];
  const largeAction = {
    ...scene(script),
    drawing: [
      ...scene(script).drawing,
      { type: 'rect', x: 5, y: 10, w: 120, h: 70, color: '#F6A632',
        motion: [{ time: 0 }, { time: 3, dx: 105 }] },
    ],
    cameraCuts,
  };

  it('rejects a static subject with small animated particles before the first scene commits', async () => {
    const circles = [0, 1, 2].map((i) => ({
      type: 'circle', x: i * 20, y: 30, r: 12, color: '#99EEFF',
      motion: [{ time: 0 }, { time: 3, dy: 120, opacity: 0.3 }],
    }));
    const director = vi.fn(async () => answer({ scenes: [{ ...scene(script), cameraCuts, drawing: [...scene(script).drawing, ...circles] }] }));
    const res = await directEditorialPlan(body, script, '9:16', false, director);
    expect(res.status).toBe(502);
    expect((await res.json()).code).toBe('weak_scene_action');
    expect(director).toHaveBeenCalledTimes(1);
  });

  it('uses the centre of the drawn pieces if an ordinary motion group omits its pivot', async () => {
    const groupedAction = {
      ...largeAction,
      groups: [{ id: 'object', motion: [{ time: 0, opacity: 0 }, { time: 2.8, opacity: 1 }] }],
      drawing: [
        ...scene(script).drawing,
        { type: 'rect', x: 40, y: 60, w: 110, h: 75, color: '#F6A632', group: 'object' },
        { type: 'circle', x: 95, y: 35, r: 20, color: '#FBE1C0', group: 'object' },
      ],
    };
    const res = await directEditorialPlan(body, script, '9:16', false, async () => answer({ scenes: [groupedAction] }));
    expect(res.status).toBe(200);
    expect((await res.json()).plan.scenes[0].groups[0]).toMatchObject({ id: 'object', x: 50, y: 56.25 });
  });

  it('requires distinct camera cuts and preserves literal narration with the moving subject', async () => {
    const invalid = { ...largeAction, cameraCuts: [cameraCuts[0], { ...cameraCuts[0], time: 2.3 }] };
    const rejected = await directEditorialPlan(body, script, '9:16', false, async () => answer({ scenes: [invalid] }));
    expect((await rejected.json()).code).toBe('invalid_camera_cuts');
    const director = vi.fn(async (_prompt: string) => answer({ scenes: [largeAction] }));
    const res = await directEditorialPlan(body, script, '9:16', false, director);
    expect(res.status).toBe(200);
    expect((await res.json()).plan.scenes[0]).toMatchObject({ text: script, actionDuration: 4, cameraCuts });
    expect(director.mock.calls[0][0]).toContain('cortes secos');
    expect(director).toHaveBeenCalledTimes(1);
  });
});

describe('customer storyboard', () => {
  const body = {continuity:{sceneMode:'storyboard'}};
  const speech = 'A ponte abriu para o barco passar. Depois fechou.';
  const firstShot = {
    ...scene('A ponte abriu para o barco passar.'),
    drawing: [
      {type:'path',path:[['M',-120,90],['L',140,90],['Q',100,140,0,155],['L',-95,145],['Z']],
        color:'#4A779C',motion:[{time:0},{time:3,dx:132}]},
      {type:'rect',x:0,y:185,w:560,h:75,color:'#68B4D2'},
    ],
  };
  const lastShot = {
    ...scene('Depois fechou.'),
    drawing: [
      {type:'rect',x:0,y:90,w:210,h:120,color:'#FBE1C0'},
      {type:'rect',x:-120,y:15,w:110,h:190,color:'#B07042',motion:[{time:0},{time:2.8,rotation:65}]},
    ],
  };

  it('keeps one billing and narration block with distinct fixed compositions', async () => {
    const result = await directEditorialPlan(body,speech,'9:16',false,async()=>answer({scenes:[firstShot,lastShot]}));
    expect(result.status).toBe(200);
    const {plan} = await result.json();
    const {storyboardSpans,storyboardShotAt} = await import('@/studio/explainer/editorialStoryboard');
    expect(plan.scenes).toHaveLength(1);
    expect(plan.scenes[0].text).toBe(speech);
    expect(plan.scenes[0].shots).toMatchObject([
      {stage:'immersive',text:firstShot.text,drawing:[{type:'path'},{type:'rect'}]},
      {stage:'immersive',text:lastShot.text},
    ]);
    const narrated = {...plan.scenes[0],voice:{duration:5,start:0,end:5,continuousTrack:true}};
    const spans = storyboardSpans(narrated);
    expect(spans[1].end).toBe(5);
    expect(spans[1].start).toBeGreaterThan(0);
    expect(storyboardShotAt(narrated,spans[1].start,5)?.shot.text).toBe(lastShot.text);
  });

  it('keeps an individually moving piece in a named group with no group trajectory', async () => {
    const grouped = {
      ...firstShot,
      groups: [{id:'boat'}],
      drawing: [{...firstShot.drawing[0], group:'boat'}, firstShot.drawing[1]],
    };
    const res = await directEditorialPlan(body,speech,'9:16',false,async()=>answer({scenes:[grouped,lastShot]}));
    expect(res.status).toBe(200);
    const {plan} = await res.json();
    const shot = plan.scenes[0].shots[0];
    expect(shot.groups[0].motion).toMatchObject([{time:0,dx:0,dy:0,scale:1,opacity:1}]);
    expect(shot.drawing[0].motion[1].dx).toBe(132);
  });

  it('refuses copied art and validates the literal script in a visual replacement', async () => {
    const repeat = await directEditorialPlan(body,speech,'9:16',false,async()=>answer({
      scenes:[firstShot,{...firstShot,text:lastShot.text}],
    }));
    expect((await repeat.json()).code).toBe('repeated_storyboard_art');
    const {reviewStoryboardDraft} = await import('./editorialStoryboardReview');
    const inspector=vi.fn(async()=>answer({
      assessment:'revise',summary:'Mostra o barco avançando antes do fechamento.',scenes:[firstShot,lastShot],
    }));
    const reviewed = await reviewStoryboardDraft({...body,images:['/9j/AAAA','/9j/BBBB']},speech,'9:16',inspector);
    expect(reviewed.status).toBe(200);
    expect((await reviewed.json()).review.changed).toBe(true);
    expect(inspector).toHaveBeenCalledTimes(1);
  });
});

describe('artwork and motion are separate stages', () => {
  it('preserves the authored geometry and adds motion only to accepted targets', async () => {
    const text = 'O barquinho virou na corrente.';
    const original = {
      ...scene(text),
      drawing:[
        {type:'rect',x:0,y:137,w:540,h:220,color:'#2B797D',anim:'shake'},
        {type:'path',group:'barco',color:'#F8DEAD',motion:[{time:0},{time:20,dy:90}],
         path:[['M',-90,0],['L',90,0],['Q',45,55,0,66],['L',-90,0],['Z']]},
        {type:'poly',group:'barco',color:'#C4A471',points:[[0,-90],[-60,0],[65,0]]},
      ],
      groups:[{id:'barco',motion:[{time:0},{time:12,dx:120}]}],
    };
    const raw=await directEditorialPlan({continuity:{sceneMode:'artwork'}},text,'9:16',false,async()=>answer({scenes:[original]}));
    expect(raw.status).toBe(200);
    const {plan}=await raw.json();
    const shot=plan.scenes[0].shots[0];
    expect(shot.drawing.every((shape: {anim:string;motion?:unknown})=>shape.anim==='none'&&!shape.motion)).toBe(true);
    expect(shot.groups[0].motion).toHaveLength(1);
    const {animateEditorialArtwork}=await import('./editorialArtwork');
    const motion={shot:0,target:'grupo:barco',keys:[{time:0},{time:2,rotation:45,dy:72}]};
    const animated=animateEditorialArtwork(plan,[motion]);
    const moved=animated.scenes[0].shots![0];
    expect(moved.drawing).toEqual(shot.drawing);
    expect(moved.backdrop).toEqual(shot.backdrop);
    expect(moved.groups![0].motion).toHaveLength(2);
    expect(shot.groups[0].motion).toHaveLength(1);
    expect(()=>animateEditorialArtwork(plan,[{...motion,target:'grupo:inexistente'}])).toThrow('não existe');
    expect(()=>animateEditorialArtwork(plan,[{...motion,keys:[{time:0},{time:6,dy:80}]}])).toThrow('inválida');
  });
});
