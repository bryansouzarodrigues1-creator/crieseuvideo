import {mkdir,writeFile} from 'node:fs/promises';
import {compileShort2D} from '../src/studio/explainer/editorialShort2D';
const script='Uma pessoa recebe o salário na carteira. Em casa, usa o dinheiro da carteira para pagar uma conta. Depois, coloca parte do dinheiro restante no cofrinho. Assim, começa a construir sua reserva financeira.';
const obj=(asset:string,at=0,tone='accent')=>({asset,at,tone,motion:'grow'});
const raw={title:'Transferências — prova de engenharia',styleResolved:'finance',theme:'midnight',scenes:[
 {text:'Uma pessoa recebe o salário na carteira.',layout:'transfer',environment:'office',objects:[obj('person'),obj('wallet',.7,'warning'),obj('banknote',1.4,'success')]},
 {text:'Em casa, usa o dinheiro da carteira para pagar uma conta.',layout:'transfer',environment:'home',objects:[obj('wallet'),obj('bill',.8,'warning'),obj('banknote',1.6,'success')]},
 {text:'Depois, coloca parte do dinheiro restante no cofrinho.',layout:'transfer',environment:'home',objects:[obj('wallet'),obj('piggybank',.8,'warning'),obj('coin',1.6,'success')]},
 {text:'Assim, começa a construir sua reserva financeira.',layout:'hero',environment:'abstract',objects:[obj('piggybank',0,'success')]}
]};
const out='tmp/editorial-short-2d-offline';
await mkdir(out,{recursive:true});
const plan=compileShort2D(raw,script,'9:16',{style:'finance',brief:'Fixture de engenharia, não gerada por IA.'});
await writeFile(out+'/plan.json',JSON.stringify({script,plan,source:'engineering_fixture'},null,2));
