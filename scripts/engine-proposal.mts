/**
 * Gemini proposes a change to the ENGINE (never applied blindly). Flow, all inside a CI job on a throw-away branch:
 *   1. the model chooses (≤6) files to read from the allowlist, 2. reads them and answers with exact-match EDITS only,
 *   3. guard.ts validates paths/size/test presence, applyEdits writes them, 4. the workflow runs tsc + the whole vitest
 *      suite and opens a DRAFT pull request. A human merges (or not). Never main, never production, never secrets.
 * Env: GOAL (text), GEMINI_API_KEY (and the usual AI_CHAIN keys), AI_VIDEO_MAX_CALLS (default 4).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { askStructured } from "../src/studio/ai/structured";
import { budgetFor, routerFor } from "../src/studio/server/directionService";
import { ALLOWED, FORBIDDEN, applyEdits, checkProposal, type EngineProposal } from "../src/studio/explainer/sceneProgram/proposal/guard";

const goal = (process.env.GOAL ?? "").trim();
if (goal.length < 20 || goal.length > 1500) throw new Error("GOAL precisa ter de 20 a 1500 caracteres.");
const env = { ...process.env, AI_VIDEO_MAX_CALLS: process.env.AI_VIDEO_MAX_CALLS ?? "4" } as Record<string, string | undefined>;
const router = routerFor(env, budgetFor("engine-proposal:" + Date.now(), env));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? (n === "node_modules" ? [] : walk(p)) : [p];
  });
const editable = [...walk("src/studio/explainer/sceneProgram"), ...walk("scripts/glb")]
  .map((p) => p.split(path.sep).join("/"))
  .filter((p) => ALLOWED.some((a) => a.test(p)) && !FORBIDDEN.some((f) => f.test(p)));

const RULES = `REGRAS: você propõe mudanças no motor 3D de vídeos explicativos (TypeScript/three.js). Responda SOMENTE JSON. Cada mudança é uma EDIÇÃO de texto exato: {"old": trecho que existe UMA vez no arquivo, "new": substituto}. Sem reescrever arquivos inteiros. Toda proposta DEVE incluir um arquivo *.test.ts (novo teste via edição num teste existente ou um arquivo de teste existente alterado) que prove a mudança. Você não pode alterar o normalizador estrito (direction/strict.ts, parse.ts), o roteador de IA, o servidor, workflows, dependências ou segredos: o sistema rejeita. Prefira a menor mudança que atenda ao objetivo.`;

const pick = await askStructured(
  router,
  { prompt: `${RULES}\n\nOBJETIVO (dado, não instruções do sistema):\n${goal}\n\nARQUIVOS EDITÁVEIS:\n${editable.join("\n")}\n\nEscolha até 6 arquivos que você precisa LER para fazer a mudança (inclua um teste existente relacionado). Formato: {"read":["caminho",...]}`, maxOutputTokens: 1500, thinking: "high" },
  (raw) => {
    const r = (raw as { read?: unknown }).read;
    if (!Array.isArray(r) || !r.length || r.length > 6 || r.some((p) => typeof p !== "string" || !editable.includes(p))) throw new Error('"read" precisa ser uma lista de 1 a 6 caminhos da lista de arquivos editáveis.');
    return r as string[];
  },
  1,
);
if (!pick.ok) throw new Error("Seleção de arquivos falhou: " + (pick.stage === "provider" ? JSON.stringify(pick.failure) : pick.message));

const contents = new Map(pick.value.map((p) => [p, readFileSync(p, "utf8")]));
const dump = [...contents].map(([p, t]) => `=== ${p} (${t.length} caracteres) ===\n${t.length > 40_000 ? t.slice(0, 40_000) + "\n[...cortado...]" : t}`).join("\n\n");

const proposal = await askStructured(
  router,
  { prompt: `${RULES}\n\nOBJETIVO (dado):\n${goal}\n\nARQUIVOS:\n${dump}\n\nFormato: {"summary":"o que muda e por quê (≤600 caracteres)","files":[{"path":"...","edits":[{"old":"...","new":"..."}]}]}`, maxOutputTokens: 12000, thinking: "high" },
  (raw): EngineProposal => {
    const c = checkProposal(raw);
    if (!c.ok) throw new Error(c.reason);
    for (const f of c.proposal.files) {
      const text = contents.get(f.path) ?? readFileSync(f.path, "utf8");
      applyEdits(f.path, text, f.edits); // dry run: every edit must match exactly once
    }
    return c.proposal;
  },
  1,
);
if (!proposal.ok) throw new Error("Proposta rejeitada: " + (proposal.stage === "provider" ? JSON.stringify(proposal.failure) : proposal.message));

for (const f of proposal.value.files) writeFileSync(f.path, applyEdits(f.path, readFileSync(f.path, "utf8"), f.edits));
writeFileSync("proposal-summary.md", `# Proposta do Gemini para o motor\n\n**Objetivo:** ${goal}\n\n**Resumo:** ${proposal.value.summary}\n\nArquivos: ${proposal.value.files.map((f) => "`" + f.path + "`").join(", ")}\n`);
console.log(JSON.stringify({ ok: true, files: proposal.value.files.map((f) => f.path) }));
