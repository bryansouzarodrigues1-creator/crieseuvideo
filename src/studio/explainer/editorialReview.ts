import {drawExplainerFrame} from './render';
import {sceneDuration,type ExplainerPlan} from './plan';
import {storyboardSpans} from './editorialStoryboard';
export type ReviewIssue={scene:number;code:'empty_art'|'small_art'|'little_motion'|'repeated_background'|'repeated_art'|'repeated_shot';message:string};
export type FrameMetric={coverage:number;motion:number;action?:number};
export type EditorialReview={scenes:number;frames:number;metrics:FrameMetric[];issues:ReviewIssue[]};
const THRESHOLD=30;
/** Keep only pixels which differ from the independently rendered backdrop.
 * This prevents moving clouds or captions from counting as foreground action. */
export function extractArt(frame:Uint8ClampedArray,back:Uint8ClampedArray):Uint8ClampedArray{
 if(frame.length!==back.length||frame.length%4!==0)throw Error('Dimensões incompatíveis.');
 const art=new Uint8ClampedArray(frame.length);
 for(let i=0;i<frame.length;i+=4){
  if(Math.abs(frame[i]-back[i])+Math.abs(frame[i+1]-back[i+1])+Math.abs(frame[i+2]-back[i+2])<THRESHOLD)continue;
  art[i]=frame[i];art[i+1]=frame[i+1];art[i+2]=frame[i+2];art[i+3]=255;
 }
 return art;
}
export function coverage(art:Uint8ClampedArray){
 let n=0;for(let i=3;i<art.length;i+=4)if(art[i])n++;
 return n/(art.length/4||1);
}
export function frameDifference(a:Uint8ClampedArray,b:Uint8ClampedArray){
 if(a.length!==b.length||a.length%4!==0)throw Error('Dimensões incompatíveis.');
 let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>=THRESHOLD)n++;
 return n/(a.length/4||1);
}
export function firstBlockingEditorialIssue(review: EditorialReview, scene: number) {
 return review.issues.find(issue=>issue.scene===scene&&
   (issue.code==='empty_art'||issue.code==='small_art'||issue.code==='little_motion'||issue.code==='repeated_shot'));
}

const maximumChange = (frames: Uint8ClampedArray[]) =>
 Math.max(frameDifference(frames[0],frames[1]),frameDifference(frames[1],frames[2]),frameDifference(frames[0],frames[2]));

export function inspectEditorialFrames(plan:ExplainerPlan):EditorialReview{
 if(plan.engine==='3d')throw Error('A revisão editorial é exclusiva do 2D/2.5D.');
 const canvas=document.createElement('canvas');canvas.width=plan.aspect==='9:16'?216:384;canvas.height=plan.aspect==='9:16'?384:216;
 const c=canvas.getContext('2d',{willReadFrequently:true});if(!c)throw Error('Canvas indisponível.');
 const report:EditorialReview={scenes:plan.scenes.length,frames:0,metrics:[],issues:[]};
 let start=0,previousBack:Uint8ClampedArray|undefined,previousArt:Uint8ClampedArray|undefined;
 try{
 for(let i=0;i<plan.scenes.length;i++){
  const scene=plan.scenes[i],duration=sceneDuration(scene);
  const outlined=plan.engine==='2d'?storyboardSpans(scene,duration):[];
  const spans=outlined.length?outlined:[{start:0,end:duration}];
  const hasCuts=plan.engine==='2d'&&!!scene.cameraCuts?.length;
  const add=(code:ReviewIssue['code'],message:string)=>report.issues.push({scene:i+1,code,message});
  let middleBack:Uint8ClampedArray|undefined, middleArt:Uint8ClampedArray|undefined;
  let maxCoverage=0, motion=0, action=0;
  for(const [shot,span] of spans.entries()){
   const arts:Uint8ClampedArray[]=[],actions:Uint8ClampedArray[]=[];
   for(const f of [.2,.5,.8]){
    const t=start+span.start+(span.end-span.start)*f;
    drawExplainerFrame(c,plan,t,'background');
    const back=c.getImageData(0,0,canvas.width,canvas.height).data;
    drawExplainerFrame(c,plan,t,'art');
    arts.push(extractArt(c.getImageData(0,0,canvas.width,canvas.height).data,back));
    report.frames++;
    if(hasCuts){
     drawExplainerFrame(c,plan,t,'action');
     actions.push(extractArt(c.getImageData(0,0,canvas.width,canvas.height).data,back));
    }
    if(f===.5)middleBack=back;
   }
   const covered=Math.max(...arts.map(coverage)), moved=maximumChange(arts);
   maxCoverage=Math.max(maxCoverage,covered);
   motion=Math.max(motion,moved);
   action=Math.max(action,hasCuts?maximumChange(actions):moved);
   if(scene.visual!=='city_night'){
    if(covered<.002)add('empty_art',`Quase nenhum elemento principal visível${outlined.length?' na tomada '+(shot+1):''}.`);
    else if(covered<(hasCuts ? .06 : .035))add('small_art',`A ação ficou pequena${outlined.length?' na tomada '+(shot+1):''}.`);
   }
   if(middleArt&&frameDifference(middleArt,arts[1])<.014)
    add('repeated_shot',`A tomada ${shot+1} repetiu a composição anterior.`);
   middleArt=arts[1];
  }
  report.metrics.push({coverage:maxCoverage,motion,...(hasCuts||outlined.length?{action}:{})});
  if(scene.visual!=='city_night'&&action<(hasCuts||outlined.length ? .008 : .004))
   add('little_motion','Os objetos quase não mudam entre os quadros da mesma tomada.');
  if(previousBack&&middleBack&&frameDifference(previousBack,middleBack)<.012)add('repeated_background','Fundo quase igual ao da cena anterior; confirme se há continuidade intencional.');
  if(previousArt&&middleArt&&maxCoverage>.005&&frameDifference(previousArt,middleArt)<.008)add('repeated_art','Composição principal quase igual à cena anterior.');
  previousBack=middleBack;previousArt=middleArt;start+=duration;
 }
 return report;
 }finally{canvas.width=1;canvas.height=1;}
}
