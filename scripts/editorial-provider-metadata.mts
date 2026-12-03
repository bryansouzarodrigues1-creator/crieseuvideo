import {mkdir,writeFile} from 'node:fs/promises';
import {editorialGeminiModel} from '../src/studio/server/ai';
import {readGeminiErrorDiagnostic} from '../src/studio/server/geminiFailure';
const out='tmp/editorial-live-proof';
await mkdir(out,{recursive:true});
const key=process.env.GEMINI_API_KEY;
if(!key)throw Error('GEMINI_API_KEY is not configured in Actions.');
const models=['gemini-3.6-flash','gemini-3.8-flash'] as const;
const selected=editorialGeminiModel();
const results=await Promise.all(models.map(async model=>{
 const started=Date.now();
 try{
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model),{headers:{'x-goog-api-key':key,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(!response.ok)return {model,metadataAccepted:false,httpStatus:response.status,diagnostic:await readGeminiErrorDiagnostic(response),durationMs:Date.now()-started};
  const raw=await response.json() as {supportedGenerationMethods?:unknown;outputTokenLimit?:unknown};
  const methods=Array.isArray(raw.supportedGenerationMethods)?raw.supportedGenerationMethods:[];
  return {model,metadataAccepted:methods.includes('generateContent'),httpStatus:response.status,supportsGenerateContent:methods.includes('generateContent'),outputTokenLimit:typeof raw.outputTokenLimit==='number'?raw.outputTokenLimit:null,durationMs:Date.now()-started};
 }catch(e){return {model,metadataAccepted:false,failure:e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'timeout':'network_or_invalid_metadata',durationMs:Date.now()-started};}
}));
await writeFile(out+'/metadata.json',JSON.stringify({source:'GitHub Actions secret, not verified deployed site secret',selected,results,inferenceCalls:0},null,2));
console.log(JSON.stringify({selected,results},null,2));
if(!results.some(r=>r.model===selected&&r.metadataAccepted))throw Error('Selected model metadata did not confirm generateContent. No inference was attempted.');
