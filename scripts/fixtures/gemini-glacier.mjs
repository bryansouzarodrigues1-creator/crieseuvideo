// Synthetic narration; actual accepted Gemini 3.6 Flash High scene from run 46280029855.
// Geometry, colors, motion and timing preserved. No credentials or personal data.
const polygon=(depth, color, points, moving=false)=>({
 type:'poly',x:0,y:0,w:120,h:120,r:60,points,color,rot:0,size:1,anim:'none',delay:0,strokeWidth:0,depth,
 ...(moving?{motion:[{time:0,dx:0,dy:0,rotation:0,scale:1,opacity:1,ease:'smooth'},{time:2,dx:40,dy:30,rotation:0,scale:1,opacity:1,ease:'linear'}]}:{})
});
export const script='Uma geleira desce lentamente pelo vale.';
export const duration=2.7999773242630384;
export const baseline={coverage:0.09898244598765432,motion:0.023136091820987654};
export const plan={title:'Geleira no Vale',aspect:'9:16',engine:'2.5d',styleResolved:'documentary',scenes:[{
 text:script,visual:'custom',mood:'neutral',palette:'teal',camera:'static',composition:'authored',groups:[],highlight:[],
 drawing:[
 polygon('back','#204658',[[-420,-150],[-280,-270],[-120,-140],[-50,-60],[-420,100]]),
 polygon('back','#bce4ef',[[-340,-220],[-280,-270],[-210,-215],[-260,-190]]),
 polygon('back','#1a3b4a',[[420,-120],[260,-260],[80,-110],[0,-30],[420,120]]),
 polygon('back','#aedce9',[[200,-210],[260,-260],[330,-200],[270,-180]]),
 polygon('back','#142d38',[[-300,-150],[300,-150],[380,430],[-380,430]]),
 polygon('middle','#7fd3e6',[[-180,-240],[60,-240],[160,-100],[220,120],[150,350],[-80,430],[-220,430],[-140,180],[-100,-30]],true),
 polygon('middle','#dbf5fc',[[-160,-240],[20,-240],[110,-120],[160,60],[80,260],[-120,380],[-170,350],[-70,160],[-60,-40]],true),
 polygon('middle','#309cb8',[[-40,-120],[40,-100],[90,40],[20,180],[-60,280],[-20,160],[30,20],[-10,-70]],true),
 polygon('middle','#1f6e82',[[150,350],[220,120],[240,250],[180,400],[-80,430],[50,380]],true),
 polygon('front','#0d1b22',[[-420,-290],[-150,-290],[-220,-100],[-180,90],[-260,300],[-340,430],[-420,430]]),
 polygon('front','#19313d',[[-220,-100],[-180,90],[-230,80],[-260,-50]]),
 polygon('front','#0a161c',[[420,-290],[120,-290],[200,-80],[170,120],[250,320],[350,430],[420,430]]),
 polygon('front','#152a36',[[200,-80],[170,120],[210,140],[240,-40]]),
 polygon('front','#060d12',[[-420,360],[-200,340],[0,380],[220,350],[420,370],[420,430],[-420,430]])
 ],backdrop:{top:'#112530',bottom:'#09151c',elements:[
 {type:'poly',x:500,y:500,w:100,h:100,color:'#153240',points:[[0,450],[180,320],[350,420],[520,280],[720,390],[900,290],[1000,400],[1000,1000],[0,1000]]},
 {type:'poly',x:500,y:500,w:100,h:100,color:'#1b3d4f',points:[[0,520],[250,380],[480,500],[750,360],[1000,480],[1000,1000],[0,1000]]}
 ]}
}]};
