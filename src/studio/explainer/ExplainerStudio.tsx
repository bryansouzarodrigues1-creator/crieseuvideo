import {isShort2DScript} from './editorialShort2D';
import {startReviewedEditorialBatch,batchMatches,acceptEditorialBlock,batchPlan,batchContinuity,approvedBlocks,pendingBlock,approveEditorialBlock,retryEditorialBlock,canExportEditorialBatch,type EditorialBatch} from './editorialBatch';
import {DEFAULT_DIRECTION,EDITORIAL_STYLES,STYLE_LABEL,normalizeDirection,type EditorialStyle} from './editorialDirection';
import {exportEditorialVideo} from './editorialExport';
import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { authorizedFetch } from '../authorizedFetch';
import { lovable } from '@/integrations/lovable';
import { generateAi3DWorld } from '../ai3d.functions';
const InlineAi3DPlayer=lazy(()=>import('../components/InlineAi3DPlayer').then(m=>({default:m.InlineAi3DPlayer})));

import type {ComplexWorldClip} from './sceneProgram/planner/complexWorldBatch';
import { ThumbsUp, ThumbsDown, Box, Clapperboard, Sparkles, Play, Pause, Download, Loader2, Film, Wand2, Mic, MicOff, FolderOpen, Upload, Trash2, Bookmark, X, Plus } from 'lucide-react';
import { listProjects, saveProject, deleteProject, listGallery, addToGallery, removeFromGallery, addToVault, vaultFor, listVault, type SavedProject, type GalleryItem } from './library';
import { Button } from '@/components/ui/button';
import { ExplainerPlan, VISUALS, MOODS, buildFallbackPlan, fitToTrack, totalDuration, sceneAt, sceneStart, sceneDuration, SCENE_LEAD, type Visual, type Mood } from './plan';
import { LocalVoiceSettings } from '../components/LocalVoiceSettings';
import {synthesizeAlexInBrowser,type AlexBrowserOptions} from '../components/alexBrowser';
import {assembleEditorialNarration} from './editorialNarration';
import { buildEditorialVoiceTrack, preferredNarrationVoice } from './voice';
import { drawExplainerFrame, drawOverlay } from './render';
import { firstBlockingEditorialIssue, inspectEditorialFrames,type EditorialReview } from './editorialReview';
import { allEditorialShots } from './editorialStoryboard';
import { storyboardArtworkFrames,storyboardFramePairs } from './storyboardFrames';
import { previewEditorialRepair,type RepairPreview } from './editorialRepairPreview';
import { detectCues } from './keywords';
import type { Toon3D } from './toon3d';
import { getBestSupportedVideoMimeType } from '../utils/videoRecorder';
import { audioCues, exportDuration, mixdown, EXPORT_FPS } from './exportTimeline';
import {prepareAi3DHandoff,saveAi3DHandoff} from './ai3dHandoff';
import {checkSceneScript} from './sceneProgram/planner/sceneScript';
import {AI3D_COOLDOWN_MS,parseAi3DCooldown} from '../ai3dCooldown';

export const SAMPLE = `Ele criou um site para a pizzaria do bairro. De graça.
Três meses depois, ninguém tinha visto.
Mandou mensagem no WhatsApp: Oi, tudo bem? Você tem interesse em um site?
Ah, legal... depois eu vejo.
As pessoas compram o que veem.
Então ele mostrou o site pronto, com nome, endereço e botão de WhatsApp.
Vendeu na primeira conversa.
Agora a pergunta é: vai ser você?`;

const AI3D_LOGIN_DRAFT_KEY = 'crieseuvideo.ai3d.login-draft.v1';
const AI3D_EXAMPLE_SCRIPT = 'Um celular aberto em uma bancada não liga porque está sem energia, e a câmera mostra a tela apagada. Uma bateria desliza até o encaixe, conecta-se à placa e faz a corrente circular. A tela acende e a câmera aproxima o circuito para mostrar a solução.';

const VISUAL_LABEL: Record<Visual, string> = { character: 'Personagem', phone_chat: 'Celular (conversa)', profile: 'Perfil / link na bio', laptop: 'Notebook', map_pins: 'Mapa', clock: 'Relógio', scale: 'Balança', eye: 'Olho', chips: 'Etiquetas', city_night: 'Cidade à noite', chart_up: 'Gráfico subindo', money: 'Dinheiro', custom: 'Desenho livre da IA' };
const MOOD_LABEL: Record<Mood, string> = { happy: 'Feliz', neutral: 'Neutro', sad: 'Triste', worried: 'Preocupado', angry: 'Bravo' };

export function ExplainerStudio({ onOpenEditor, onOpenVideo, experimental3D = false, commercial = false, onCreditSpent }: {
  onOpenEditor: () => void;
  onOpenVideo: () => void;
  experimental3D?: boolean;
  commercial?: boolean;
  onCreditSpent?: () => void;
}) {
  const [script, setScript] = useState('');
  const [direction,setDirection]=useState(DEFAULT_DIRECTION);
  const [batch,setBatch]=useState<EditorialBatch|null>(null);
  const partial=!!batch&&batch.plans.length<batch.parts.length;
  const pending=!!batch&&pendingBlock(batch);
  const locked=!!batch?.plans.length;
  const [revisionNotes,setRevisionNotes]=useState('');
  const generationLock=useRef(false);
  const [, setVaultCount] = useState(0);
  const [aspect, setAspect] = useState<'9:16' | '16:9'>('9:16');
  const [plan, setPlan] = useState<ExplainerPlan>({ title: 'Novo projeto', aspect: '9:16', scenes: [] });
  void buildFallbackPlan;
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [proposal,setProposal]=useState<{base:ExplainerPlan;engine:string;index:number;summary:string;edits:unknown[];preview:RepairPreview|null}|null>(null);
  const [undoEdit,setUndoEdit]=useState<{before:ExplainerPlan;after:ExplainerPlan}|null>(null);
  const [review,setReview]=useState<{plan:ExplainerPlan;engine:string;report:EditorialReview}|null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const voice = 'local';
  const voiceOn = false;
  const [engine, setEngine] = useState<'2d' | '2.5d' | '3d'>(experimental3D ? '3d' : commercial ? '2.5d' : '2d');
  const [engine3dMode,setEngine3dMode] = useState<'advanced'|'classic'>('advanced');
  const [ai3dProvider,setAi3dProvider] = useState<'auto'|'gemini'|'lovable'>('gemini');
  const [ai3dCooldownUntil,setAi3dCooldownUntil] = useState(0);
  const [ai3dCooldownSeconds,setAi3dCooldownSeconds] = useState(0);
  const [ai3dClip,setAi3dClip] = useState<ComplexWorldClip|null>(null);
  const [ai3dUsedProvider,setAi3dUsedProvider] = useState<'gemini'|'lovable'|'demo'|null>(null);
  const [ai3dLoginNeeded,setAi3dLoginNeeded] = useState(false);
  const [ai3dAuthStatus,setAi3dAuthStatus] = useState<'checking'|'authenticated'|'unauthenticated'|'unavailable'>('checking');
  const [ai3dLoginBusy,setAi3dLoginBusy] = useState(false);
  const [ai3dEmailOpen,setAi3dEmailOpen] = useState(false);
  const [ai3dEmail,setAi3dEmail] = useState('');
  const [ai3dEmailBusy,setAi3dEmailBusy] = useState(false);
  const [ai3dEmailSent,setAi3dEmailSent] = useState(false);
  const sendAi3D = useServerFn(generateAi3DWorld);
  const toonRef = useRef<Toon3D | null>(null);
  const [toonReady, setToonReady] = useState(0);
  const [genId, setGenId] = useState<string | null>(null);
  const [rated, setRated] = useState<'yes' | 'no' | 'sent' | null>(null);
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<'creative' | 'gallery'>('creative');
  const [fast2D,setFast2D]=useState(true);
  const [projectId, setProjectId] = useState(() => `p${Date.now().toString(36)}`);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [library, setLibrary] = useState(false);
  const [listening, setListening] = useState<'rec' | 'busy' | null>(null);
  const [trackName, setTrackName] = useState('');
  const trackRef = useRef<AudioBuffer | null>(null);
  const micRef = useRef<MediaRecorder | null>(null);
  const voiceKey = voice;
  const sceneScriptCheck=checkSceneScript(prepareAi3DHandoff(script,aspect,voiceOn,voice).script);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const exportingRef = useRef(false);
  const buffers = useRef(new Map<string, AudioBuffer>());
  const ctx = () => (audioRef.current ??= new AudioContext());
  useEffect(()=>{
    if(!ai3dCooldownUntil)return;
    const update=()=>{
      const remaining=Math.max(0,Math.ceil((ai3dCooldownUntil-Date.now())/1000));
      setAi3dCooldownSeconds(remaining);
      if(remaining===0)setAi3dCooldownUntil(0);
    };
    update();
    const interval=window.setInterval(update,250);
    return ()=>window.clearInterval(interval);
  },[ai3dCooldownUntil]);

  // The OAuth account chooser is not a completed login. React to a *real*
  // Supabase session, including a Google redirect returning to the same page.
  useEffect(()=>{
    if(engine!=='3d'||engine3dMode!=='advanced')return;
    let active=true;
    let subscription:{unsubscribe:()=>void}|undefined;
    const check=async()=>{
      try {
        const {data,error}=await supabase.auth.getSession();
        if(!active)return;
        setAi3dAuthStatus(error?'unavailable':data.session?.access_token?'authenticated':'unauthenticated');
        if(data.session?.access_token)setAi3dLoginNeeded(false);
      }catch{
        if(active)setAi3dAuthStatus('unavailable');
      }
    };
    try{
      const {data}=supabase.auth.onAuthStateChange((_event,session)=>{
        if(!active)return;
        setAi3dAuthStatus(session?.access_token?'authenticated':'unauthenticated');
        if(session?.access_token)setAi3dLoginNeeded(false);
      });
      subscription=data.subscription;
    }catch{
      setAi3dAuthStatus('unavailable');
    }
    void check();
    // Mobile Google sign-in can leave the app and return via a browser tab.
    // Checking on focus/visibility handles that without triggering generation.
    const focus=()=>{void check();};
    const visible=()=>{if(document.visibilityState==='visible')void check();};
    window.addEventListener('focus',focus);
    document.addEventListener('visibilitychange',visible);
    return ()=>{
      active=false;subscription?.unsubscribe();
      window.removeEventListener('focus',focus);
      document.removeEventListener('visibilitychange',visible);
    };
  },[engine,engine3dMode]);

  // A full-page OAuth redirect must not erase the user's unsubmitted script.
  // Keep it in tab-scoped storage only until the next app load; never store
  // consent, credentials, provider tokens or charge automatically.
  useEffect(()=>{
    try{
      const raw=sessionStorage.getItem(AI3D_LOGIN_DRAFT_KEY);
      if(!raw)return;
      sessionStorage.removeItem(AI3D_LOGIN_DRAFT_KEY);
      const draft:unknown=JSON.parse(raw);
      if(!draft||typeof draft!=='object')return;
      const parsed=draft as Record<string,unknown>;
      if(typeof parsed.script==='string'&&parsed.script.length<=1500&&parsed.script.trim()){
        setScript(current=>current.trim()?current:parsed.script as string);
      }
      if(parsed.aspect==='9:16'||parsed.aspect==='16:9')setAspect(parsed.aspect);
      if(parsed.engine==='2d'||parsed.engine==='2.5d'||(experimental3D&&parsed.engine==='3d'))setEngine(parsed.engine);
      setDirection(normalizeDirection(parsed.direction));
      if(!commercial&&(parsed.mode==='creative'||parsed.mode==='gallery'))setMode(parsed.mode);
      if(parsed.provider==='auto'||parsed.provider==='gemini'||parsed.provider==='lovable')
        setAi3dProvider(parsed.provider);
    }catch{/* blocked sessionStorage is not a login failure */}
  },[]);

  /** Schedule every narrated scene from timeline time `from`; returns a stop function. */
  const startAudio = (from: number, extra?: AudioNode) => {
    const ac = ctx(); void ac.resume();
    const now = ac.currentTime + 0.05, nodes: AudioBufferSourceNode[] = [];
    if (plan.track && trackRef.current) {
      const src = ac.createBufferSource(); src.buffer = trackRef.current; src.connect(ac.destination); if (extra) src.connect(extra);
      src.start(now, Math.min(from, trackRef.current.duration)); return () => { try { src.stop(); } catch {} };
    }
    plan.scenes.forEach((s, i) => {
      const buf = s.voice && buffers.current.get(`${voiceKey}|${s.text}`); if (!buf) return;
      const at = sceneStart(plan, i) + SCENE_LEAD - from;
      if (at + buf.duration <= 0) return;
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); if (extra) src.connect(extra);
      src.start(now + Math.max(0, at), Math.max(0, -at)); nodes.push(src);
    });
    return () => nodes.forEach((n) => { try { n.stop(); } catch {} });
  };

  const timeRef = useRef(0);
  const total = totalDuration(plan);

  useEffect(() => { document.fonts?.load("40px 'Lilita One'").then(() => draw(timeRef.current)); }, []);
  useEffect(() => {
    if (engine !== '3d' || toonRef.current) return;
    let alive = true;
    import('./toon3d').then(({ Toon3D }) => { if (alive) { toonRef.current = new Toon3D(); setToonReady((n) => n + 1); } });
    return () => { alive = false; };
  }, [engine]);
  const draw = (t: number, force = false) => {
    if (exportingRef.current && !force) return;
    const c = canvasRef.current?.getContext('2d'); if (!c) return;
    const toon = toonRef.current;
    if (engine === '3d' && toon && plan.scenes.length) { toon.render(plan, t, c.canvas.width, c.canvas.height); c.drawImage(toon.canvas, 0, 0); drawOverlay(c, plan, t); }
    else drawExplainerFrame(c, plan, t);
  };
  useEffect(() => { draw(timeRef.current); }, [plan, engine, toonReady]);
  const rate = async (rating: 'yes' | 'no', why = '') => {
    if (!genId) return;
    if (rating === 'no' && !why) { setRated('no'); return; }
    setRated('sent');
    await authorizedFetch('/api/ai/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rate', id: genId, rating, reason: why || undefined }) }).catch(() => {});
  };

  useEffect(() => {
    if (!playing || exportingRef.current) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      timeRef.current += (now - last) / 1000; last = now;
      if (timeRef.current >= total) { timeRef.current = 0; setPlaying(false); }
      draw(timeRef.current); setTime(timeRef.current); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const stop = startAudio(timeRef.current);
    return () => { cancelAnimationFrame(raf); stop(); };
  }, [playing, plan, total, engine, toonReady]);

  // Library: load on mount, autosave the current project after edits.
  useEffect(() => {
    // Open the latest real project; never seed a sample that would autosave itself back.
    const all = listProjects(); setProjects(all); setGallery(listGallery()); setVaultCount(listVault().length);
    // Do not auto-open old previews on startup. Existing saved projects stay in Meus projetos.
  }, []);
  useEffect(() => {
    if (!script.trim() && !plan.scenes.length) return;
    const id = setTimeout(() => { saveProject({ id: projectId, title: plan.title || script.slice(0, 40), script, direction, batch:batch??undefined, plan, updatedAt: Date.now() }); setProjects(listProjects()); }, 800);
    return () => clearTimeout(id);
  }, [plan, script, direction, projectId, batch, partial]);
  const openProject = (p: SavedProject) => { if(busy||recording!==null)return; setRevisionNotes('');if(!experimental3D&&p.plan.engine==='3d'){setNote('Projeto 3D preservado no laboratório experimental.');return;} setBatch(p.batch??null); if(p.batch)setMode('creative'); setDirection(normalizeDirection(p.direction??p.plan.direction)); setAi3dClip(null); setEngine3dMode('classic'); setPlaying(false); trackRef.current = null; setTrackName(''); setProjectId(p.id); setScript(p.script); setAspect(p.plan.aspect); setPlan(p.plan); setEngine(p.plan.engine ?? '2d'); seek(0); setLibrary(false); };
  const newProject = () => { if(busy||recording!==null)return; setRevisionNotes('');setBatch(null); setDirection(DEFAULT_DIRECTION); setAi3dClip(null); setEngine3dMode('advanced'); setPlaying(false); trackRef.current = null; setTrackName(''); setProjectId(`p${Date.now().toString(36)}`); setScript(''); setPlan({ title: 'Novo projeto', aspect, scenes: [] }); setLibrary(false); };

  const transcribe = async (blob: Blob, name: string) => {
    const fd = new FormData(); fd.append('file', blob, name);
    const r = await authorizedFetch('/api/ai/transcribe', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Falha ao transcrever.');
    return String(d.text || '');
  };
  const toggleDictation = async () => {
    if (micRef.current) { micRef.current.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream); const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); micRef.current = null; setListening('busy');
        try { const type = rec.mimeType || 'audio/webm'; const text = await transcribe(new Blob(chunks, { type }), `fala.${type.includes('mp4') ? 'm4a' : 'webm'}`); setScript((s) => (s.trim() ? `${s.trim()}\n${text}` : text)); setNote('Roteiro ditado adicionado.'); }
        catch (e: any) { setNote(e.message); } finally { setListening(null); }
      };
      rec.start(); micRef.current = rec; setListening('rec');
    } catch { setNote('Não consegui acessar o microfone.'); }
  };
  const useOwnAudio = async (file: File) => {
    unlockAudio(); setNote('Lendo seu áudio…');
    try {
      if(file.size>24_000_000)throw new Error('Áudio muito grande: use até 24 MB.');
      const audio=await ctx().decodeAudioData(await file.arrayBuffer());
      if(!Number.isFinite(audio.duration)||audio.duration<=0)throw new Error('Áudio inválido.');
      setPlaying(false);trackRef.current=audio;setTrackName(file.name);
      setPlan(p=>p.scenes.length&&!partial?fitToTrack(p,audio.duration):p);
      seek(0);
      setNote('Áudio importado localmente. Se ainda não houver cenas, escreva o roteiro e crie a animação quando desejar. Nenhuma IA foi chamada para importar.');
      return true;
    } catch (e: any) { setNote(e.message || 'Áudio inválido.'); return false; }
  };
  // Use real scene clip lengths as in the successful autonomous render proof.
  const generateSceneAlex=async(options:Omit<AlexBrowserOptions,'text'>)=>{
    if(busy||partial||recording!==null||generationLock.current||engine!=='2d'||!plan.scenes.length)throw Error('Crie as cenas 2D antes de gerar a narração sincronizada.');
    if(plan.scenes.map(s=>s.text.trim()).join(' ').replace(/\s+/g,' ')!==script.trim().replace(/\s+/g,' '))throw Error('As cenas não correspondem ao roteiro atual. Gere a direção antes da voz.');
    generationLock.current=true;setBusy(true);setPlaying(false);
    try{
      unlockAudio();const ac=ctx();const clips:AudioBuffer[]=[];
      for(let i=0;i<plan.scenes.length;i++){
        if(options.signal.aborted)throw Error('Narração cancelada.');
        options.onStatus?.('Narração da cena '+(i+1)+' de '+plan.scenes.length);
        const file=await synthesizeAlexInBrowser({...options,text:plan.scenes[i]!.text,onStatus:s=>options.onStatus?.('Cena '+(i+1)+'/'+plan.scenes.length+': '+s)});
        clips.push(await ac.decodeAudioData(await file.arrayBuffer()));
      }
      if(options.signal.aborted)throw Error('Narração cancelada.');
      const timed=assembleEditorialNarration(plan,clips,ac);
      trackRef.current=timed.track;setTrackName('Alex · sincronizado por cena');setPlan(timed.plan);seek(0);
      try{setReview({plan:timed.plan,engine:'2d',report:inspectEditorialFrames(timed.plan)});}catch{setReview(null);}
      setNote('Alex sincronizado com as durações reais de cada cena. Nenhuma chamada à IA de direção.');
    }finally{generationLock.current=false;setBusy(false);}
  };
  const removeTrack = () => { trackRef.current = null; setTrackName(''); setPlaying(false); setPlan((p) => ({ ...p, track: undefined, scenes: p.scenes.map(({ voice: _v, ...r }) => r) })); };
  const generateGeminiVoice = async () => {
    if (!batch?.billingId || !canExportEditorialBatch(batch) || busy || recording !== null) return;
    unlockAudio();
    setBusy(true);
    setPlaying(false);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error('Entre novamente para gerar a narração.');
      const result = await buildEditorialVoiceTrack({
        context: ctx(), plan, batch,
        token: data.session.access_token, userId: data.session.user.id,
        voice: preferredNarrationVoice(plan.styleResolved || direction.style),
        onProgress: (index) => setNote(`Narrando cena ${index} de ${plan.scenes.length}…`),
      });
      trackRef.current = result.audio;
      setTrackName('Narração Gemini');
      setPlan(result.plan);
      seek(0);
      setNote('Narração Gemini pronta para ouvir e baixar com o vídeo.');
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Não foi possível preparar a narração.');
    } finally {
      setBusy(false);
    }
  };

  const saveDrawing = (i: number) => {
    const s = plan.scenes[i]; if (!s.drawing) return;
    addToGallery(s.text.slice(0, 50), s.drawing); setGallery(listGallery()); setNote('Desenho salvo na galeria.');
  };

  const seek = (t: number) => { timeRef.current = t; setTime(t); draw(t); };

  /** Mobile browsers only allow sound when unlocked inside a tap. */
  const unlockAudio = () => {
    const ac = ctx(); void ac.resume();
    const b = ac.createBuffer(1, 1, 22050), src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.start();
  };
  const openAdvanced3D = (text=script) => {
    // Optional separate editor remains available; never sends a model request.
    try {
      const handoff=prepareAi3DHandoff(text,aspect,voiceOn,voice);
      saveAi3DHandoff(window.sessionStorage,handoff);
      window.location.assign('/motor-3d/ia');
    } catch {
      setNote('Não foi possível transferir o roteiro. Copie o texto antes de abrir o laboratório separado.');
    }
  };

  /** Explicit, offline engineering sample using the same real stage as generated AI 3D. */
  const openSmartphoneDemo = async () => {
    if (busy) return;
    setPlaying(false);
    try {
      const { buildSmartphoneAssemblyDemo } = await import('./sceneProgram/demo/smartphoneAssembly');
      setAi3dClip(buildSmartphoneAssemblyDemo());
      setAi3dUsedProvider('demo');
      setNote('Demonstração local de 12s: problema → solução, com textos explicativos sincronizados na prévia e no MP4. Sem custo; para voz, copie a narração e carregue um áudio próprio ou licenciado na prévia.');
    } catch (error) {
      setNote('Falha ao montar demonstração 3D: ' + (error instanceof Error ? error.message : String(error)));
    }
  };

  const loginForAi3D = async () => {
    if(ai3dLoginBusy||busy)return;
    setAi3dLoginBusy(true);
    setNote('Escolha sua conta do Google e conclua o login. A geração não começará automaticamente.');
    try {
      // The SDK may redirect the whole browser; preserve only the draft.
      try{
        sessionStorage.setItem(AI3D_LOGIN_DRAFT_KEY,JSON.stringify({
          script,aspect,engine,mode,direction,provider:ai3dProvider
        }));
      }catch{/* login may still work without draft persistence */}
      const result=await lovable.auth.signInWithOAuth('google',{
        redirect_uri:window.location.origin+window.location.pathname
      });
      if(result.error){
        setNote('O login do Google não foi concluído: '+result.error.message);
        return;
      }
      if(result.redirected){
        setNote('Finalize a seleção no Google e volte ao CrieSeuVideo. Sua conta será verificada antes de permitir a geração.');
        return;
      }
      // The Lovable adapter has already stored the OAuth tokens in Supabase.
      const {data,error}=await supabase.auth.getSession();
      if(error||!data.session?.access_token){
        setAi3dAuthStatus('unauthenticated');
        setNote('O Google retornou, mas a sessão ainda não foi confirmada. Reabra a página e verifique se o navegador permitiu o login.');
        return;
      }
      setAi3dAuthStatus('authenticated');
      setAi3dLoginNeeded(false);
      try{sessionStorage.removeItem(AI3D_LOGIN_DRAFT_KEY);}catch{}
      setNote('Conta conectada! Ao clicar em Criar cena 3D pela IA, você solicita uma tentativa que pode consumir créditos.');
    }catch(e){
      setNote('Falha ao entrar: '+(e instanceof Error?e.message:String(e)));
    }finally{
      setAi3dLoginBusy(false);
    }
  };

  const sendEmailLogin = async () => {
    if(busy||ai3dEmailBusy)return;
    const email=ai3dEmail.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      setNote('Informe um e-mail válido para receber seu link de acesso.');
      return;
    }
    setAi3dEmailBusy(true);setAi3dEmailSent(false);
    try{
      // Preserve only the work-in-progress, not any credit consent.
      try{
        sessionStorage.setItem(AI3D_LOGIN_DRAFT_KEY,JSON.stringify({
          script,aspect,provider:ai3dProvider
        }));
      }catch{/* Safari/private mode might restrict sessionStorage */}
      const {error}=await supabase.auth.signInWithOtp({
        email,
        options:{
          shouldCreateUser:true,
          emailRedirectTo:window.location.origin+window.location.pathname
        }
      });
      if(error){
        setNote('Não foi possível enviar o link: '+error.message+
          '. Se o provedor de e-mail estiver desativado no Lovable, será preciso habilitá-lo.');
        return;
      }
      setAi3dEmailSent(true);
      setNote('Enviamos uma solicitação de acesso. Confira a caixa de entrada e o spam do seu e-mail. Abra o link preferencialmente no mesmo navegador. Nenhuma IA foi acionada.');
    }catch(e){
      setNote('Falha ao solicitar o login por e-mail: '+(e instanceof Error?e.message:String(e)));
    }finally{
      setAi3dEmailBusy(false);
    }
  };

  const generate = async (text = script,replacePending=false) => {
    if(engine==='3d' && engine3dMode==='advanced'){
      if(ai3dCooldownSeconds>0){
        setNote(`Aguarde ${ai3dCooldownSeconds}s para tentar novamente. A geração NÃO será iniciada automaticamente e nenhuma chamada adicional foi feita.`);
        return;
      }
      const handoff=prepareAi3DHandoff(text,aspect,voiceOn,voice);
      const requested=handoff.script;
      const validation=checkSceneScript(requested);
      if(!validation.ok){
        setNote('A cena 3D não pôde ser criada: '+validation.description+' Nenhum crédito de IA foi usado.');
        document.getElementById('ex-script')?.focus();
        return;
      }
      setNote('');setBusy(true);setPlaying(false);setAi3dLoginNeeded(false);
      try{
        // The existing server function is protected; no anonymous paid calls.
        const {data:{session},error:sessionError}=await supabase.auth.getSession();
        if(sessionError||!session?.access_token){
          setAi3dAuthStatus('unauthenticated');
          setAi3dLoginNeeded(true);
          throw new Error('Para criar cenários 3D, entre na sua conta. Não foi feita nenhuma chamada paga.');
        }
        // A valid authenticated request can reach the paid provider.
        // Lock locally as well, so rapid double taps on mobile cannot result
        // in confusing repeated errors or accidental retries.
        const requestedAt=Date.now();
        setAi3dCooldownUntil(requestedAt+AI3D_COOLDOWN_MS);
        setAi3dCooldownSeconds(Math.ceil(AI3D_COOLDOWN_MS/1000));
        const generated=await sendAi3D({
          data:{script:requested,provider:ai3dProvider,confirmCost:true},
          headers:{Authorization:`Bearer ${session.access_token}`},
        });
        setAi3dClip(generated.clip);
        setAi3dUsedProvider(generated.provider);
        const shortened=handoff.fullScriptLength>requested.length;
        setNote(`Cena 3D validada pelo ${generated.provider==='lovable'?'Lovable':'Gemini'}: ${generated.clip.audit.objectCount} objetos e ${generated.clip.program.shots.length} tomadas.${shortened?' Mostrei só as primeiras frases; o roteiro integral permanece no campo.':''} Para colocar voz no MP4, importe MP3/WAV no player ao lado.`);
      }catch(e){
        const retryIn=parseAi3DCooldown(e);
        if(retryIn!==null){
          setAi3dCooldownUntil(Date.now()+retryIn*1000);
          setAi3dCooldownSeconds(retryIn);
          setNote(`Aguarde ${retryIn}s para uma nova tentativa. O servidor bloqueou este pedido antes de chamar a IA, para evitar gastos repetidos. Nenhuma nova geração começará automaticamente.`);
        }else{
          setNote('A cena 3D não pôde ser gerada: '+(e instanceof Error?e.message:String(e)));
        }
      }finally{setBusy(false);}
      return;
    }
    if(text.trim().length<4){
      setNote('Descreva a animação em pelo menos quatro caracteres antes de criar.');
      document.getElementById('ex-script')?.focus();
      return;
    }
    if(generationLock.current||busy||recording!==null)return;
    if(batch&&pending&&!replacePending){setNote('Confira a prévia e aprove a etapa atual antes de criar a próxima.');return;}
    if(batch&&canExportEditorialBatch(batch)&&!replacePending){setNote('Todas as cenas estão aprovadas. Baixe o vídeo completo ou comece um novo projeto.');return;}
    if(replacePending&&!window.confirm('Refazer somente a etapa não aprovada? Esta solicitação usa a cota do Gemini. As cenas aprovadas serão preservadas.'))return;
    generationLock.current=true;
    setBusy(true); setNote(''); setPlaying(false);
    try {
      unlockAudio();
      const {data: sessionData,error: sessionError}=await supabase.auth.getSession();
      if(sessionError||!sessionData.session?.access_token){
        setNote('Entre com sua conta Google para solicitar direção do Gemini.');
        return;
      }
      const editorial=engine!=='3d'&&mode==='creative';
      const short2d = !commercial && editorial && engine === '2d' && fast2D;
      if (short2d && !batch?.plans.length && !isShort2DScript(text)) {
        throw new Error('No 2D rápido, use até 60 palavras e 450 caracteres ou escolha o 2D autoral.');
      }
      const savedBatch = batch && (batch.plans.length || batchMatches(batch,text,engine,aspect,direction)) ? batch : null;
      let work = editorial
        ? (savedBatch ? (replacePending ? retryEditorialBlock(savedBatch) : { ...savedBatch, reviewRequired: true })
          : startReviewedEditorialBatch(text, engine, aspect, direction, short2d))
        : null;
      const firstPaidRequest = commercial && work && !work.billingId;
      if (work && firstPaidRequest) {
        const billingId = crypto.randomUUID();
        work = { ...work, billingId };
        const retryable = savedBatch ? { ...savedBatch, billingId } : work;
        setBatch(retryable);
        saveProject({ id: projectId, title: plan.title, script: text, direction, batch: retryable, plan, updatedAt: Date.now() });
      }
      if(work&&!batchMatches(work,text,engine,aspect,direction))throw Error('O roteiro ou a direção mudou. Retome o projeto original ou comece um novo.');
      const requestText = work ? work.parts[work.plans.length] : text;
      if (work) setNote(work.sceneMode === 'short2d'
        ? 'Dirigindo o vídeo 2D inteiro em uma chamada…'
        : `Criando cena ${work.plans.length + 1} de ${work.parts.length}…`);
      const commercialRequest = commercial && work?.billingId ? {
        projectId: work.billingId, fullScript: work.script, scene: work.plans.length + 1,
        aspect: work.aspect, engine: work.engine,
      } : undefined;
      const frameIssue = replacePending && shouldCheckPendingScene
        ? firstBlockingEditorialIssue(currentReview ?? inspectEditorialFrames({...plan,engine}),plan.scenes.length)
        : undefined;
      const artworkFirst=commercialRequest?.engine==='2d'&&commercialRequest.scene===1;
      const adjustment=frameIssue?.message??revisionNotes.trim();
      const requestedDirection=(replacePending||artworkFirst)&&adjustment
        ? {...direction,brief:(direction.brief.slice(0,170)+'\nAjuste desta cena: '+adjustment).slice(0,600)}
        : direction;
      const input={script:requestText,aspect,engine,mode,commercial:commercialRequest,direction:requestedDirection,
        continuity:work?batchContinuity(work):undefined};
      const submit=async(payload: Record<string,unknown>)=>{
        const response=await fetch('/api/ai/explainer-plan',{
          method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionData.session.access_token},
          body:JSON.stringify({...input,...payload}),
        });
        return {response,data:await response.json()};
      };
      let artwork=artworkFirst?work?.artwork:undefined;
      let directedPlan: ExplainerPlan;
      let reviewNote: string | undefined;
      if(!artwork){
        if(artworkFirst)setNote('Criando as ilustrações…');
        const {response,data}=await submit({artworkFirst,gallery:mode==='gallery'?[...gallery,...vaultFor(text)]:[]});
        if(!response.ok)throw Error(data.error||'Falha ao criar.');
        if(artworkFirst&&typeof data.artworkSeal==='string'&&work){
          artwork={plan:data.plan,seal:data.artworkSeal};
          work={...work,artwork};
          setBatch(work);
          saveProject({id:projectId,title:artwork.plan.title,script:text,direction,batch:work,plan,updatedAt:Date.now()});
        }
        directedPlan=data.plan;
      }else{
        directedPlan=artwork.plan;
      }
      if(artwork&&work){
        setNote('Conferindo as ilustrações e planejando os movimentos…');
        const {response,data}=await submit({action:'animateArtwork',artwork:artwork.plan,artworkSeal:artwork.seal,
          images:storyboardArtworkFrames(artwork.plan)});
        if(!response.ok){
          if(data.code==='artwork_needs_revision'||data.code==='invalid_artwork_seal'){
            work={...work,artwork:undefined};
            setBatch(work);
            setRevisionNotes(typeof data.error==='string'?data.error.slice(0,360):'');
            saveProject({id:projectId,title:plan.title,script:text,direction,batch:work,plan,updatedAt:Date.now()});
          }
          throw Error(data.error||'Falha ao animar a ilustração.');
        }
        directedPlan=data.plan;
        work={...work,artwork:undefined};
        reviewNote='Ilustrações conferidas e animadas. Revise a cena.';
      }else if(artworkFirst&&!replacePending&&directedPlan.scenes[0]?.shots){
        setNote('Conferindo as tomadas que saíram na tela…');
        try{
          const reviewResponse=await fetch('/api/ai/explainer-plan',{
            method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionData.session.access_token},
            body:JSON.stringify({action:'reviewStoryboard',script:requestText,engine,aspect,commercial:commercialRequest,
              direction:requestedDirection,continuity:work?batchContinuity(work):undefined,images:storyboardFramePairs(directedPlan)}),
          });
          const reviewed=await reviewResponse.json();
          if(!reviewResponse.ok||typeof reviewed.review?.summary!=='string')throw Error(reviewed.error||'Revisão inválida.');
          if(reviewed.plan){
            const candidate:ExplainerPlan=reviewed.plan;
            const issue=firstBlockingEditorialIssue(inspectEditorialFrames(candidate),1);
            if(issue)throw Error(issue.message);
            directedPlan=candidate;
          }
          reviewNote=reviewed.review.changed?'O Gemini revisou e ajustou as tomadas.':'O Gemini conferiu os quadros da prévia.';
        }catch{
          reviewNote='A revisão automática não concluiu. Confira a prévia antes de aprovar.';
        }
      }
      const accepted=work?acceptEditorialBlock(work,directedPlan):null;
      const incomplete=!!accepted&&accepted.plans.length<accepted.parts.length;
      const merged=accepted?batchPlan(accepted):directedPlan;
      const track = trackRef.current;
      const generatedPlan:ExplainerPlan=track&&!incomplete ? fitToTrack(merged, track.duration) : merged;
      setBatch(accepted);
      setRevisionNotes('');
      setPlan(generatedPlan);
      const firstNewScene=work?work.plans.reduce((n,p)=>n+p.scenes.length,0):0;
      seek(sceneStart(generatedPlan,firstNewScene)+0.05);
      let blockingIssue: string | undefined;
      if(engine!=='3d')try{
        const report=inspectEditorialFrames({...generatedPlan,engine});
        setReview({plan:generatedPlan,engine,report});
        if(commercialAuto2D&&(generatedPlan.scenes.at(-1)?.cameraCuts||generatedPlan.scenes.at(-1)?.shots)){
          blockingIssue=firstBlockingEditorialIssue(report,generatedPlan.scenes.length)?.message;
        }
      }catch{setReview(null);}
      for (const sc of directedPlan.scenes.flatMap(allEditorialShots)) if (sc.visual === 'custom' && sc.drawing?.length) addToVault(sc.text, sc.drawing);
      setVaultCount(listVault().length);
      setGenId(null); setRated(null); setReason('');
      if(accepted){
        if (commercial) onCreditSpent?.();
        saveProject({id:projectId,title:generatedPlan.title,script:text,direction,batch:accepted,plan:generatedPlan,updatedAt:Date.now()});
        setNote(blockingIssue
          ? blockingIssue+' Use Refazer esta cena.'
          : accepted.sceneMode === 'short2d' ? 'Vídeo 2D criado. Confira a prévia e aprove para baixar.'
          : reviewNote??`Cena ${accepted.plans.length} de ${accepted.parts.length} pronta para sua avaliação.`);
        return;
      }
      authorizedFetch('/api/ai/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'log', script: text, plan: merged, engine, keywords: detectCues(text).map((c) => c.tag) }) })
        .then((r) => r.json()).then((d) => d.id && setGenId(d.id)).catch(() => {});
      setNote(`Gemini High dirigiu ${generatedPlan.scenes.length} cenas. Revise a prévia antes de exportar.`);
      setPlaying(true);
    } catch (e: any) { setNote(e.message); } finally { generationLock.current=false;setBusy(false); }
  };

  const updateScene = (i: number, patch: Partial<ExplainerPlan['scenes'][number]>) => {
    if(batch){setNote('As cenas deste projeto são revisadas por etapa. Para alterar o roteiro, crie um novo projeto.');return;}
    setPlan((p) => ({ ...p, scenes: p.scenes.map((s, k) => (k === i ? { ...s, ...patch, ...(patch.text !== undefined && patch.text !== s.text ? { voice: undefined } : {}) } : s)) }));
  };
  const approveCurrentBlock=()=>{
    if(!batch||busy||recording!==null)return;
    if(shouldCheckPendingScene){
      try{
        const report=currentReview??inspectEditorialFrames({...plan,engine});
        setReview({plan,engine,report});
        const issue=firstBlockingEditorialIssue(report,plan.scenes.length);
        if(issue){setNote(issue.message+' Use Refazer esta cena.');return;}
      }catch{
        setNote('Não foi possível conferir a prévia. Tente abrir a cena novamente.');
        return;
      }
    }
    const next=approveEditorialBlock(batch);
    setBatch(next);setRevisionNotes('');
    saveProject({id:projectId,title:plan.title,script,direction,batch:next,plan,updatedAt:Date.now()});
    setNote(canExportEditorialBatch(next)?'Todas as cenas aprovadas. Confira a narração e baixe o vídeo completo.':'Cena aprovada. Você pode criar a próxima quando desejar.');
  };
  const jumpTo = (i: number) => seek(sceneStart(plan, i) + 0.6);
  const currentReview=review?.plan===plan&&review.engine===engine?review.report:null;
  const commercialAuto2D=commercial&&engine==='2d';
  const shouldCheckPendingScene=commercialAuto2D&&pending&&!!(plan.scenes.at(-1)?.cameraCuts||plan.scenes.at(-1)?.shots);
  const pendingSceneIssue=shouldCheckPendingScene&&currentReview
    ? firstBlockingEditorialIssue(currentReview,plan.scenes.length)
    : undefined;
  const requestGeminiReview=async()=>{
    if(busy||locked||recording!==null||engine==='3d'||!plan.scenes.length)return;
    const index=sceneAt(plan,time)?.index??0,scene=plan.scenes[index];
    if(scene.composition!=='authored'||scene.visual!=='custom'){setNote('Selecione uma cena autoral para revisar.');return;}
    if(!window.confirm('Enviar três quadros e os dados desta cena ao Google Gemini? A solicitação pode consumir cota da API. Nenhuma nova chamada será feita automaticamente.'))return;
    setBusy(true);setPlaying(false);setProposal(null);
    try{
      const {data}=await supabase.auth.getSession();
      if(!data.session?.access_token)throw Error('Entre na sua conta antes de solicitar a revisão.');
      await document.fonts.ready;
      const canvas=document.createElement('canvas');canvas.width=aspect==='9:16'?360:640;canvas.height=aspect==='9:16'?640:360;
      const context=canvas.getContext('2d');if(!context)throw Error('Canvas indisponível.');
      const images=[.2,.5,.8].map(f=>{
        drawExplainerFrame(context,{...plan,engine},sceneStart(plan,index)+sceneDuration(scene)*f);
        return canvas.toDataURL('image/jpeg',.72).split(',')[1];
      });
      canvas.width=1;canvas.height=1;
      const response=await fetch('/api/ai/explainer-plan',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action:'review',script:scene.text,scene,engine,aspect,direction:plan.direction??direction,images})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Falha na revisão.');
      if(typeof result.summary!=='string'||!Array.isArray(result.edits))throw Error('Proposta inválida.');
      const preview=result.edits.length?previewEditorialRepair({...plan,engine,aspect},index,result.edits):null;
      setProposal({base:plan,engine,index,summary:result.summary,edits:result.edits,preview});
      setNote('Revisão recebida. Nenhuma alteração foi aplicada.');
    }catch(e){setNote(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };
  const applyProposal=()=>{
    if(!proposal||proposal.base!==plan||proposal.engine!==engine||busy||locked||recording!==null)return;
    try{
      if(!proposal.preview||proposal.preview.blocked||proposal.preview.noVisibleChange)throw Error('Correção bloqueada pela conferência local.');
      const after=proposal.preview.candidate;
      const report=proposal.preview.after;
      setPlaying(false);setPlan(after);setUndoEdit({before:plan,after});
      setReview({plan:after,engine,report});setProposal(null);
      setNote('Correções aplicadas. Confira o resultado e desfaça se necessário.');
    }catch(e){setNote(e instanceof Error?e.message:String(e));}
  };
  const reviewFrames=()=>{
    setPlaying(false);
    try{setReview({plan,engine,report:inspectEditorialFrames({...plan,engine})});}
    catch(e){setReview(null);setNote('Não consegui revisar os quadros: '+(e instanceof Error?e.message:String(e)));}
  };
  const voiced = plan.scenes.length > 0 && (plan.track ? !!trackRef.current : plan.scenes.every((s) => s.voice));

      /**
   * Deterministic export. Timeline = source of truth:
   *  - frame 0 is drawn at t = 0 before recording starts;
   *  - narration/track is mixed offline onto the timeline (sample-exact) and played once, only into the recorder;
   *  - the audio clock (or performance.now when silent) drives t, and each frame is drawn at an exact n / fps;
   *  - the recorder stops only after the whole timeline plus the tail has been rendered AND the audio has ended.
   */
  const exportVideo = async () => {
    if(busy||batch&&!canExportEditorialBatch(batch)){setNote('Crie e aprove todas as cenas antes de baixar o vídeo completo.');return;}
    if(engine!=='3d'&&!trackRef.current&&!window.confirm('Este projeto está sem narração. Baixar o vídeo sem voz?'))return;
    const canvas = canvasRef.current;
    if (!canvas) { setNote('Canvas indisponível.'); return; }
    if(engine==='3d'&&(typeof MediaRecorder === 'undefined'||typeof canvas.captureStream !== 'function')){setNote('Este navegador não grava vídeo.');return;}
    if (exportingRef.current || !plan.scenes.length) return;
    exportingRef.current = true; setPlaying(false); setRecording(0); setNote('');
    let timer = 0, src: AudioBufferSourceNode | null = null, stream: MediaStream | null = null;
    try {
      unlockAudio();
      await document.fonts?.load("40px 'Lilita One'").catch(() => {});
      if(engine!=='3d'){
        const snapshot={...plan,engine,aspect};
        const target=document.createElement('canvas');target.width=canvas.width;target.height=canvas.height;
        try{
          const result=await exportEditorialVideo({plan:snapshot,track:trackRef.current,canvas:target,onProgress:setRecording});
          const link=document.createElement('a');link.href=URL.createObjectURL(result.blob);
          link.download=(snapshot.title.replace(/[^\p{L}\d]+/gu,'-').slice(0,40)||'animacao')+'.'+result.filenameExtension;
          link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
          setNote('Vídeo '+result.filenameExtension.toUpperCase()+' exportado com '+result.frames+' quadros fixos a '+result.fps+' FPS'+(snapshot.track?', com narração.':', sem narração.'));
          return;
        }finally{target.width=1;target.height=1;}
      }
      const ac = ctx(); await ac.resume();
      const fps = EXPORT_FPS;

      // 1) timeline + audio mixdown
      const cues = voiced ? audioCues({ plan, voiceKey, buffers: buffers.current, track: trackRef.current }) : [];
      const duration = exportDuration(plan, cues);
      const silent = cues.length > 0 && ac.state !== 'running';
      if (silent) setNote('O navegador bloqueou o áudio: exportando sem voz.');
      const mix = cues.length && !silent ? await mixdown(cues, duration, ac.sampleRate) : null;

      // 2) the first frame is t = 0, on screen before the recorder starts
      timeRef.current = 0; setTime(0); draw(0, true);

      // 3) video track: frames are pushed by us (requestFrame) when supported, otherwise sampled at fps
      stream = canvas.captureStream(0);
      const vtrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
      const manual = typeof vtrack?.requestFrame === 'function';
      if (!manual) { vtrack?.stop(); stream = canvas.captureStream(fps); }
      const push = () => { if (manual) vtrack.requestFrame(); };
      const dest = mix ? ac.createMediaStreamDestination() : null;
      dest?.stream.getAudioTracks().forEach((tr) => stream!.addTrack(tr));

      const { mimeType } = getBestSupportedVideoMimeType();
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000, ...(mix ? { audioBitsPerSecond: 128_000 } : {}) });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise<void>((resolve, reject) => {
        rec.onstop = () => resolve();
        rec.onerror = (e) => reject((e as unknown as { error?: Error }).error ?? new Error('Falha na gravação do vídeo.'));
      });
      rec.start(250);
      push(); // frame 0

      // 4) one clock for picture and sound; the audio starts LEAD seconds after the recorder (t = 0 held meanwhile)
      const LEAD = 0.15, startAt = ac.currentTime + LEAD, perf0 = performance.now() + LEAD * 1000;
      if (mix && dest) { src = ac.createBufferSource(); src.buffer = mix; src.connect(dest); src.start(startAt); }
      const clock = () => (mix ? ac.currentTime - startAt : (performance.now() - perf0) / 1000);

      let frame = 0, pct = -1;
      await new Promise<void>((resolve, reject) => {
        timer = window.setInterval(() => {
          try {
            const now = clock(), t = Math.min(Math.max(0, now), duration), n = Math.floor(t * fps + 1e-6);
            if (n !== frame) { frame = n; draw(n / fps, true); push(); }
            const p = Math.min(99, Math.round((t / duration) * 100)); if (p !== pct) { pct = p; setRecording(p); }
            if (now >= duration) { window.clearInterval(timer); resolve(); }
          } catch (e) { window.clearInterval(timer); reject(e); }
        }, 1000 / (fps * 2));
      });

      // 5) last frame held, audio ended: flush and stop
      draw(Math.floor(duration * fps) / fps, true); push();
      await new Promise((r) => setTimeout(r, 150));
      rec.requestData(); rec.stop(); await stopped;
      const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
      if (!blob.size) throw new Error('A gravação saiu vazia.');
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `${plan.title.replace(/[^\p{L}\d]+/gu, '-').slice(0, 40) || 'animacao'}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      if (!silent) setNote(`Vídeo exportado: ${duration.toFixed(1)} s${mix ? ', com voz' : ''}.`);
    } catch (e: any) {
      setNote(`Não consegui exportar: ${e?.message || e}`);
    } finally {
      window.clearInterval(timer);
      try { src?.stop(); } catch {}
      stream?.getTracks().forEach((tr) => tr.stop());
      exportingRef.current = false; setRecording(null); seek(0);
    }
  };

  const current = sceneAt(plan, time)?.index ?? 0;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const dims = aspect === '9:16' ? { width: 720, height: 1280 } : { width: 1280, height: 720 };

  return (
    <div className="production-workspace explainer-workspace">
      <nav className="production-nav">
        <div className="production-brand"><Clapperboard /><strong>CrieSeuVideo <span>Studio</span></strong></div>
        <div className="explainer-nav-links">
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setLibrary(true)}><FolderOpen />Meus projetos</Button>
          {!commercial && <Button variant="ghost" size="sm" onClick={onOpenEditor}>Editor de cenas</Button>}
          {experimental3D&&<Button variant="ghost" size="sm" onClick={onOpenVideo}><Film />Vídeo por IA</Button>}
          {experimental3D&&<a href="/motor-3d" className="native-3d-nav-link" aria-label="Abrir motor 3D experimental">
            <Box size={17}/> Motor 3D <span>novo</span>
          </a>}
        </div>
      </nav>
      <main className="explainer-layout">
        <section className="explainer-panel">
          <p className="explainer-kicker">CRIESEUVIDEO — ESTÚDIO DE ANIMAÇÃO {experimental3D?'2D/3D':'2D E 2.5D'}</p>
          <h1>Do roteiro à animação.</h1>
          <p className="explainer-sub">{experimental3D?'Escolha Motion 2D, Motion 2.5D ou o motor 3D.':'Crie animações autorais 2D e 2.5D. O Gemini interpreta seu roteiro e direção artística.'} A geração pode consumir cota.</p>
          <label className="explainer-label" htmlFor="ex-script">Roteiro / narração</label>
          <textarea id="ex-script" className="explainer-textarea" value={script} maxLength={1500} disabled={busy||locked||recording!==null} onChange={(e) => {setScript(e.target.value);setAi3dClip(null);}} rows={9} placeholder="Escreva as falas do seu vídeo." />
          <div className="explainer-row">
            {!commercial && <Button size="sm" variant={listening === 'rec' ? 'destructive' : 'secondary'} onClick={toggleDictation} disabled={busy||locked||recording!==null||listening === 'busy'}>{listening === 'busy' ? <Loader2 className="animate-spin" /> : listening === 'rec' ? <MicOff /> : <Mic />}{listening === 'rec' ? 'Parar e transcrever' : listening === 'busy' ? 'Transcrevendo…' : 'Ditar roteiro'}</Button>}
            <label className="explainer-file-btn"><Upload />{trackName ? 'Trocar áudio' : 'Usar meu áudio'}<input type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void useOwnAudio(f); }} /></label>
            {trackName && <Button size="sm" variant="ghost" onClick={removeTrack} aria-label="Remover áudio"><X />{trackName.slice(0, 18)}</Button>}
          </div>
          <p className="explainer-label">Motor de animação</p>
          <div className="explainer-row">
            {experimental3D&&<>
            <Button size="sm" variant={engine === '3d' && engine3dMode==='advanced' ? 'default' : 'secondary'} disabled={busy||locked||recording!==null} onClick={() => { setPlaying(false); setEngine('3d'); setEngine3dMode('advanced'); }} aria-pressed={engine === '3d' && engine3dMode==='advanced'}><Box />3D Avançado (IA)</Button>
            <Button size="sm" variant={engine === '3d' && engine3dMode==='classic' ? 'default' : 'secondary'} disabled={busy||locked||recording!==null} onClick={() => { setPlaying(false); setEngine('3d'); setEngine3dMode('classic'); }} aria-pressed={engine === '3d' && engine3dMode==='classic'}>3D Toon clássico</Button>
            </>}
            <Button size="sm" variant={engine === '2d' ? 'default' : 'secondary'} disabled={busy||locked||recording!==null} onClick={() => { setPlaying(false); setEngine('2d'); setPlan(p=>({...p,engine:'2d'})); }} aria-pressed={engine === '2d'}>Motion 2D</Button>
            <Button size="sm" variant={engine === '2.5d' ? 'default' : 'secondary'} disabled={busy||locked||recording!==null} onClick={() => { setPlaying(false); setEngine('2.5d'); setPlan(p=>({...p,engine:'2.5d'})); }} aria-pressed={engine === '2.5d'}>Motion 2.5D</Button>
          </div>
          {engine!=='3d'&&<section style={{display:'grid',gap:8,marginTop:12}}>
            <label className="explainer-label" htmlFor="ex-direction-style">Direção artística</label>
            <select id="ex-direction-style" className="explainer-voice-select" value={direction.style} disabled={busy||locked||recording!==null} onChange={e=>setDirection(d=>({...d,style:e.target.value as EditorialStyle}))}>
              {EDITORIAL_STYLES.map(style=><option key={style} value={style}>{STYLE_LABEL[style]}</option>)}
            </select>
            <label className="explainer-label" htmlFor="ex-direction-brief">Como você quer que o vídeo pareça? (opcional)</label>
            <textarea id="ex-direction-brief" className="explainer-textarea" rows={3} maxLength={600} value={direction.brief} disabled={busy||locked||recording!==null} onChange={e=>setDirection(d=>({...d,brief:e.target.value}))} placeholder="Ex.: documentário histórico, mapas animados, reconstruções e cores cinematográficas."/>
            <p className="explainer-sub">A descrição orienta as imagens, não será narrada.</p>
            {plan.styleResolved&&<p className="explainer-sub">Direção do vídeo atual: {STYLE_LABEL[plan.styleResolved]}{plan.styleSummary?' — '+plan.styleSummary:''}</p>}
          </section>}
          {engine==='3d' && engine3dMode==='advanced' ? (
            <div className="explainer-advanced-settings" role="group" aria-label="Gerador 3D avançado">
              <p className="explainer-sub">O Gemini ou a IA do Lovable criam uma cena inédita com cenário, objetos, câmera e movimento no motor SceneProgram3D. A prévia aparece neste editor; não usamos o antigo Toon.</p>
              <label className="explainer-label" htmlFor="ex-ai3d-provider">IA responsável pelo cenário 3D</label>
              <select id="ex-ai3d-provider" className="explainer-voice-select" value={ai3dProvider}
                disabled={busy} onChange={e=>{setAi3dProvider(e.target.value as 'auto'|'gemini'|'lovable');}}>
                <option value="auto">Automático: Lovable, depois Gemini se falhar</option>
                <option value="gemini">Gemini direto</option>
                <option value="lovable">IA do Lovable</option>
              </select>
              <p className="explainer-sub" role="note">
                O clique em <strong>Criar cena 3D pela IA</strong> inicia uma geração que pode consumir créditos mesmo se falhar. No modo Automático, Lovable e Gemini podem ser consultados; selecione um provedor específico para limitar a uma chamada.
              </p>
              {ai3dCooldownSeconds>0&&<p className="explainer-sub" role="status"
                aria-label="Tempo restante para nova tentativa 3D">
                <strong>Aguarde {ai3dCooldownSeconds}s para criar outra cena.</strong>{' '}
                Essa proteção evita chamadas duplicadas. Quando chegar a zero, você poderá clicar em Criar novamente.
              </p>}
              <p className="explainer-sub">Uma descrição de pelo menos 45 caracteres gera uma cena de 8 segundos. Com 2 ou 3 frases ou linhas, são 8–12 segundos e tomadas separadas. Vídeos maiores exigem etapas. Sem chamadas automáticas ou demonstrações como substituto.</p>
              <p className="explainer-sub" role="status" aria-label="Orientação do roteiro 3D">
                {sceneScriptCheck.description}{' '}
                {!sceneScriptCheck.ok&&'Ajuste o roteiro antes de clicar em Criar. Nenhuma chamada paga será feita enquanto o texto estiver inválido.'}
              </p>
              <Button size="sm" variant="outline" onClick={()=>{
                setScript(AI3D_EXAMPLE_SCRIPT);setAi3dClip(null);setNote('Exemplo preenchido. O clique em Criar solicita uma geração que pode consumir créditos.');
                document.getElementById('ex-script')?.focus();
              }}>
                Usar exemplo de problema e solução
              </Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void openSmartphoneDemo()}>
                <Box /> Ver explicação do celular (12s, sem IA)
              </Button>
              <p className="explainer-sub">Exemplo narrativo com problema e solução na tela e no MP4, sem cobrar créditos. A voz é opcional via importação de MP3/WAV no player. Esse botão não gera o seu roteiro por IA.</p>
              {ai3dAuthStatus==='authenticated'
                ? <p className="explainer-sub" role="status">Conta conectada ao CrieSeuVideo. O clique em Criar cena 3D pela IA solicita a geração e pode consumir créditos.</p>
                : <>
                  <p className="explainer-sub" role="status">
                    {ai3dAuthStatus==='checking'
                      ? 'Verificando sua sessão do Google…'
                      : ai3dAuthStatus==='unavailable'
                        ? 'Não foi possível verificar o login nesta prévia. Se o problema persistir depois de escolher a conta, tente abrir o site em uma aba normal.'
                        : ai3dLoginNeeded
                          ? 'Você ainda precisa concluir o login com Google para gerar cenas 3D.'
                          : 'Faça login com Google antes de usar Gemini ou Lovable. O teste gratuito não exige login.'}
                  </p>
                  <Button size="sm" variant="secondary" disabled={busy||ai3dLoginBusy||ai3dAuthStatus==='checking'}
                    onClick={()=>void loginForAi3D()}>
                    {ai3dLoginBusy?'Conectando conta…':'Entrar com Google para gerar 3D'}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy||ai3dEmailBusy}
                    onClick={()=>setAi3dEmailOpen(v=>!v)}>
                    {ai3dEmailOpen?'Fechar login por e-mail':'Não aparece uma conta? Entrar por e-mail'}
                  </Button>
                  {ai3dEmailOpen&&<div className="explainer-advanced-settings"
                    role="group" aria-label="Login sem Google">
                    <p className="explainer-sub">Você também pode solicitar um link para entrar ou criar sua conta no CrieSeuVideo sem usar o seletor do Google.</p>
                    <label className="explainer-label" htmlFor="ex-ai3d-login-email">Seu e-mail</label>
                    <input id="ex-ai3d-login-email" type="email" autoComplete="email"
                      className="explainer-badge-input" placeholder="voce@exemplo.com"
                      value={ai3dEmail} onChange={e=>{setAi3dEmail(e.target.value);setAi3dEmailSent(false);}}
                      disabled={ai3dEmailBusy} style={{width:'100%',maxWidth:360}}/>
                    <Button size="sm" variant="secondary" disabled={busy||ai3dEmailBusy}
                      onClick={()=>void sendEmailLogin()}>
                      {ai3dEmailBusy?'Solicitando link…':'Enviar link para entrar'}
                    </Button>
                    {ai3dEmailSent&&<p className="explainer-sub" role="status">
                      Confira seu e-mail e abra o link de acesso; o vídeo não será gerado automaticamente.
                    </p>}
                  </div>}
                </>}
            </div>
          ) : (<>
            {commercial
              ? <p className="explainer-sub">Use um crédito para criar o vídeo completo e aprove as cenas à medida que ficam prontas.</p>
              : <>
                <Button size="sm" variant="outline" disabled={busy||ai3dLoginBusy} onClick={()=>void loginForAi3D()}>Entrar com Google</Button>
                <p className="explainer-label">Modo de criação</p>
                <div className="explainer-row">
                  {([['creative', 'Criativo'], ['gallery', 'Minha galeria']] as const).map(([m, label]) => (
                    <Button key={m} size="sm" variant={mode === m ? 'default' : 'secondary'} disabled={busy||locked||recording!==null} onClick={() => setMode(m)} aria-pressed={mode === m}>{label}</Button>
                  ))}
                </div>
                {engine==='2d'&&mode==='creative'&&<div className="explainer-row" role="group" aria-label="Modo Motion 2D"><Button size="sm" variant={fast2D?'default':'secondary'} disabled={busy||locked||recording!==null} onClick={()=>setFast2D(true)} aria-pressed={fast2D}>2D rápido</Button><Button size="sm" variant={!fast2D?'default':'secondary'} disabled={busy||locked||recording!==null} onClick={()=>setFast2D(false)} aria-pressed={!fast2D}>2D autoral</Button></div>}
                {engine === '2d' && mode === 'creative' && fast2D && <p className="explainer-sub">Uma chamada para até 60 palavras e 450 caracteres.</p>}
              </>}
          </>)}
          <div className="explainer-row">
            {(['9:16', '16:9'] as const).map((a) => (
              <Button key={a} variant={aspect === a ? 'default' : 'secondary'} size="sm" disabled={busy||locked||recording!==null} onClick={() => { setAspect(a); setPlan((p) => ({ ...p, aspect: a })); }}>{a === '9:16' ? 'Vertical 9:16' : 'Horizontal 16:9'}</Button>
            ))}
          </div>
          {commercial && batch?.billingId && canExportEditorialBatch(batch) && (
            <Button variant="secondary" size="sm" disabled={busy || recording !== null} onClick={() => void generateGeminiVoice()}>
              <Mic />Gerar narração Gemini
            </Button>
          )}
          <LocalVoiceSettings text={script} disabled={busy||recording!==null} onAudio={engine==='3d'&&engine3dMode==='advanced'?undefined:useOwnAudio} onSceneAudio={engine!=='3d'&&plan.scenes.length&&(!batch||canExportEditorialBatch(batch))?generateSceneAlex:undefined}/>
          {engine==='3d'&&engine3dMode==='advanced'&&
            <p className="explainer-sub">Depois de gerar a cena, importe seu áudio no player 3D para incluí-lo no MP4.</p>}
          {batch&&<section className="space-y-3 border-t border-border py-4" aria-label="Aprovação das cenas">
            <div className="flex flex-wrap items-center justify-between gap-2"><strong>{approvedBlocks(batch)} de {batch.parts.length} cenas aprovadas</strong><Button variant="ghost" size="sm" disabled={busy||recording!==null} onClick={newProject}><Plus/>Novo projeto</Button></div>
            <ol className="grid gap-2">
              {batch.parts.map((part,index)=><li key={index} className="flex min-w-0 items-center gap-3 border-b border-border py-2">
                <Button size="sm" variant="ghost" disabled={index>=batch.plans.length||busy||recording!==null} onClick={()=>{setPlaying(false);jumpTo(batch.plans.slice(0,index).reduce((n,p)=>n+p.scenes.length,0));}}>Cena {index+1}</Button>
                <span className="min-w-0 flex-1 truncate text-sm" title={part}>{part}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{index<approvedBlocks(batch)?'Aprovada':index<batch.plans.length?'Em revisão':'Aguardando'}</span>
              </li>)}
            </ol>
            {pending&&<>
              <Button disabled={busy||recording!==null||!!pendingSceneIssue} onClick={approveCurrentBlock}><ThumbsUp/>Aprovar cena {approvedBlocks(batch)+1}</Button>
              {!commercialAuto2D&&<>
                <label className="explainer-label block" htmlFor="ex-revision">O que precisa melhorar?</label>
                <textarea id="ex-revision" className="explainer-textarea" rows={2} maxLength={400} disabled={busy||recording!==null} value={revisionNotes} onChange={e=>setRevisionNotes(e.target.value)} placeholder="Ex.: a roda precisa ficar na mão do mecânico."/>
              </>}
              <Button variant="outline" disabled={busy||recording!==null||approvedBlocks(batch)!==batch.plans.length-1} onClick={()=>void generate(script,true)}><Wand2/>{commercialAuto2D?'Refazer esta cena':'Refazer somente esta cena'}</Button>
            </>}
          </section>}
          <Button className="explainer-generate" onClick={() => generate()}
            disabled={busy || recording!==null || pending || !!batch&&canExportEditorialBatch(batch) ||
              (engine==='3d'&&engine3dMode==='advanced'&&ai3dCooldownSeconds>0)}>
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{busy ? 'Criando cena…' : engine==='3d'&&engine3dMode==='advanced' ? ai3dCooldownSeconds>0?`Aguarde ${ai3dCooldownSeconds}s`:'Criar cena 3D pela IA' : pending?'Aguardando sua aprovação':batch&&canExportEditorialBatch(batch)?'Cenas aprovadas':partial?'Criar próxima cena':'Criar primeira cena'}
          </Button>
          {note && <p className="explainer-note" role="status">{note}</p>}
          {engine==='3d'&&engine3dMode==='advanced'&&
            <Button variant="ghost" size="sm" onClick={()=>openAdvanced3D()}
              disabled={busy||script.trim().length<45}>Abrir laboratório 3D separado (opcional)</Button>}

          {!(engine==='3d'&&engine3dMode==='advanced') && <div className="explainer-scenes">
            <p className="explainer-label">Cenas ({plan.scenes.length})</p>
            {plan.scenes.map((s, i) => (
              <div key={i} className={`explainer-scene ${i === current ? 'is-active' : ''}`} onClick={() => jumpTo(i)}>
                <span className="explainer-scene-n">{i + 1}</span>
                <div className="explainer-scene-body">
                  <input value={s.text} disabled={busy||locked||recording!==null} onChange={(e) => updateScene(i, { text: e.target.value })} aria-label={`Texto da cena ${i + 1}`} />
                  <div className="explainer-row">
                    <select disabled={busy||locked||recording!==null} value={s.visual} onChange={(e) => updateScene(i, { visual: e.target.value as Visual })} aria-label="Visual">
                      {VISUALS.map((v) => <option key={v} value={v}>{VISUAL_LABEL[v]}</option>)}
                    </select>
                    <select disabled={busy||locked||recording!==null} value={s.mood} onChange={(e) => updateScene(i, { mood: e.target.value as Mood })} aria-label="Expressão">
                      {MOODS.map((m) => <option key={m} value={m}>{MOOD_LABEL[m]}</option>)}
                    </select>
                    <input className="explainer-badge-input" placeholder="Etiqueta" disabled={busy||locked||recording!==null} value={s.label || ''} onChange={(e) => updateScene(i, { label: e.target.value || undefined })} aria-label="Etiqueta" />
                    {s.drawing && s.visual === 'custom' && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); saveDrawing(i); }}><Bookmark />Salvar na galeria</Button>}
                  </div>
                </div>
              </div>
            ))}
          </div>}
        </section>

        {engine==='3d'&&engine3dMode==='advanced' ? (
          <Suspense fallback={<section className="explainer-stage"><p role="status">Carregando motor 3D…</p></section>}>
            <InlineAi3DPlayer clip={ai3dClip} aspect={aspect} provider={ai3dUsedProvider}/>
          </Suspense>
        ) : (
        <section className="explainer-stage">
          <div className={`explainer-canvas-wrap ${aspect === '9:16' ? 'is-portrait' : ''}`}>
            <canvas ref={canvasRef} key={aspect} {...dims} style={!plan.scenes.length ? { display: 'none' } : undefined} onClick={() => { if (exportingRef.current) return; unlockAudio(); setPlaying((p) => !p); }} />
            {!plan.scenes.length && (
              <div className="explainer-empty-preview" role="status" aria-label="Novo projeto sem vídeo gerado">
                <Clapperboard aria-hidden="true" />
                <h2>Seu próximo vídeo começa aqui</h2>
                <p>{experimental3D ? 'Escreva o roteiro e escolha um motor para gerar a prévia.' : 'Escreva o roteiro, gere e aprove uma cena por vez.'}</p>
                <div className="explainer-empty-actions">
                  <Button size="sm" onClick={() => document.getElementById('ex-script')?.focus()}>Escrever roteiro</Button>
                  {experimental3D && <a href="/motor-3d" className="native-3d-nav-link">Testar motor 3D</a>}
                  {projects.length > 0 && <Button size="sm" variant="outline" onClick={() => setLibrary(true)}>Meus projetos ({projects.length})</Button>}
                </div>
              </div>
            )}
          </div>
          <div className="explainer-controls">
            <Button size="icon" variant="secondary" onClick={() => { unlockAudio(); setPlaying((p) => !p); }} aria-label={playing ? 'Pausar' : 'Reproduzir'} disabled={busy||recording !== null || !plan.scenes.length}>{playing ? <Pause /> : <Play />}</Button>
            <input type="range" min={0} max={total} step={0.01} value={time} onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }} aria-label="Linha do tempo" disabled={recording !== null || !plan.scenes.length} />
            <span className="explainer-time">{fmt(time)} / {fmt(total)}</span>
            <Button onClick={exportVideo} disabled={busy||recording !== null || !plan.scenes.length||!!batch&&!canExportEditorialBatch(batch)}>{recording !== null ? <><Loader2 className="animate-spin" />{recording}%</> : <><Download />Baixar vídeo completo</>}</Button>
          </div>
          {engine!=='3d'&&plan.scenes.length>0&&<div className="explainer-scene" role="group" aria-label="Revisão visual local">
            <div className="explainer-scene-body">
              <strong>Revisão visual local</strong>
              <p className="explainer-sub">Analisa três quadros reais por cena, separando cenário, arte e legendas. Não chama IA e não garante qualidade estética.</p>
              <Button size="sm" variant="secondary" disabled={busy||recording!==null} onClick={reviewFrames}>Revisar quadros</Button>
              {!commercial && <Button size="sm" variant="outline" disabled={busy||locked||recording!==null} onClick={()=>void requestGeminiReview()}>Pedir revisão Gemini da cena atual (experimental)</Button>}
              {proposal?.base===plan&&proposal.engine===engine&&<div role="status">
                <p><strong>Cena {proposal.index+1}:</strong> {proposal.summary}</p>
                <p>{proposal.edits.length} correções propostas.</p>
                <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:160,overflow:'auto'}}>{JSON.stringify(proposal.edits,null,2)}</pre>
                {proposal.preview&&<>
                  <p>Comparação local: {proposal.preview.resolved.length} alertas resolvidos, {proposal.preview.introduced.length} novos.</p>
                  {proposal.preview.frames.map(frame=><div key={frame.fraction}>
                    <p>{Math.round(frame.fraction*100)}% da cena</p>
                    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
                      <div>Antes<img src={frame.before} alt="Quadro original" style={{width:'100%',display:'block'}}/></div>
                      <div>Depois<img src={frame.after} alt="Quadro corrigido proposto" style={{width:'100%',display:'block'}}/></div>
                    </div>
                  </div>)}
                  {proposal.preview.introduced.map(i=><p key={i.scene+'-'+i.code}>Novo alerta na cena {i.scene}: {i.message}</p>)}
                  {proposal.preview.blocked&&<p role="alert">Bloqueado: a correção criou uma cena praticamente vazia.</p>}
                  {proposal.preview.noVisibleChange&&<p role="alert">Bloqueado: não houve mudança perceptível nos três quadros.</p>}
                  <p className="explainer-sub">A comparação não garante qualidade estética; aprove somente após conferir os quadros.</p>
                </>}
                <Button size="sm" disabled={!proposal.preview||proposal.preview.blocked||proposal.preview.noVisibleChange||busy||recording!==null} onClick={applyProposal}>Aplicar correções</Button>
                <Button size="sm" variant="ghost" onClick={()=>setProposal(null)}>Descartar</Button>
              </div>}
              {undoEdit?.after===plan&&<Button size="sm" variant="outline" disabled={busy||locked||recording!==null} onClick={()=>{setPlaying(false);setPlan(undoEdit.before);setUndoEdit(null);setReview(null);setNote('Alterações desfeitas.');}}>Desfazer última correção</Button>}
              {currentReview&&<div role="status">
                <p>{currentReview.frames} quadros · {currentReview.issues.length} alertas. Alertas são sugestões, não impedem a exportação.</p>
                {currentReview.issues.length===0&&<p>Nenhuma anomalia detectada nas amostras; confira a prévia.</p>}
                {currentReview.issues.map(issue=><div key={issue.scene+'-'+issue.code} className="explainer-row">
                  <Button size="sm" variant="outline" disabled={recording!==null} onClick={()=>{setPlaying(false);seek(sceneStart(plan,issue.scene-1)+0.05);}}>Cena {issue.scene}</Button>
                  <span>{issue.message}</span>
                </div>)}
              </div>}
            </div>
          </div>}
          {genId && rated !== 'sent' && (
            <div className="explainer-scene" role="group" aria-label="Avaliação">
              <div className="explainer-scene-body">
                <strong>Era o que você queria?</strong>
                <div className="explainer-row">
                  <Button size="sm" variant="secondary" onClick={() => void rate('yes')}><ThumbsUp />Sim</Button>
                  <Button size="sm" variant={rated === 'no' ? 'default' : 'secondary'} onClick={() => void rate('no')}><ThumbsDown />Não</Button>
                </div>
                {rated === 'no' && (<>
                  <textarea className="explainer-textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="O que ficou errado? Ex: falei de link na bio e apareceu WhatsApp" aria-label="Motivo" />
                  <Button size="sm" onClick={() => void rate('no', reason.trim() || 'sem motivo')}>Enviar</Button>
                </>)}
              </div>
            </div>
          )}
          {rated === 'sent' && <p className="explainer-note" role="status">Obrigado! A IA vai usar isso nos próximos vídeos.</p>}
          <p className="explainer-hint"><Wand2 /> Toque numa cena para ir até ela e troque o visual, a expressão ou a etiqueta.</p>
        </section>
        )}
      </main>
      {library && (
        <div className="explainer-drawer" role="dialog" aria-label="Meus projetos" onClick={() => setLibrary(false)}>
          <div className="explainer-drawer-body" onClick={(e) => e.stopPropagation()}>
            <div className="explainer-row"><strong>Meus projetos</strong><Button size="sm" onClick={newProject}><Plus />Novo</Button><Button size="icon" variant="ghost" onClick={() => setLibrary(false)} aria-label="Fechar"><X /></Button></div>
            <p className="explainer-sub">Tudo é salvo automaticamente neste aparelho.</p>
            {projects.map((p) => (
              <div key={p.id} className={`explainer-scene ${p.id === projectId ? 'is-active' : ''}`} onClick={() => openProject(p)}>
                <div className="explainer-scene-body"><strong>{p.title || 'Sem título'}</strong><small>{p.plan.scenes.length} cenas · {new Date(p.updatedAt).toLocaleString('pt-BR')}</small></div>
                <Button size="icon" variant="ghost" aria-label="Apagar projeto" onClick={(e) => { e.stopPropagation(); deleteProject(p.id); if (p.id === projectId) { newProject(); setLibrary(true); } setProjects(listProjects()); }}><Trash2 /></Button>
              </div>
            ))}
            <p className="explainer-label">Galeria de desenhos ({gallery.length})</p>
            {gallery.length === 0 && <p className="explainer-sub">Salve desenhos livres das cenas para a IA reaproveitar no modo "Minha galeria".</p>}
            {gallery.map((g) => (
              <div key={g.id} className="explainer-scene"><div className="explainer-scene-body"><span>{g.name}</span></div>
                <Button size="icon" variant="ghost" aria-label="Remover da galeria" onClick={() => { removeFromGallery(g.id); setGallery(listGallery()); }}><Trash2 /></Button></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
