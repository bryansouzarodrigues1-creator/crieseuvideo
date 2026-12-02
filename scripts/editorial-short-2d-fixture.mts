import {mkdir,writeFile} from 'node:fs/promises';
import {compileShort2D} from '../src/studio/explainer/editorialShort2D';
const script='Você trabalha para ganhar dinheiro. Parte vai para despesas. Quando investe, seu dinheiro pode crescer. O importante é começar com planejamento.';
const obj=(asset:string,at=0,tone='accent')=>({asset,at,tone,motion:'grow'});
const raw={title:'Dinheiro',styleResolved:'finance',theme:'midnight',scenes:[
 {text:'Você trabalha para ganhar dinheiro.',layout:'flow',objects:[obj('person'),obj('coin',1.5,'success')]},
 {text:'Parte vai para despesas.',layout:'compare',objects:[obj('coin'),obj('house',1.3,'warning')]},
 {text:'Quando investe, seu dinheiro pode crescer.',layout:'flow',objects:[obj('coin'),obj('chart',2,'success')]},
 {text:'O importante é começar com planejamento.',layout:'hero',objects:[obj('clock')]}
]};
const out='tmp/editorial-short-2d-offline';
await mkdir(out,{recursive:true});
const plan=compileShort2D(raw,script,'9:16',{style:'finance',brief:'Fixture de engenharia, não gerada por IA.'});
await writeFile(out+'/plan.json',JSON.stringify({script,plan,source:'engineering_fixture'},null,2));
