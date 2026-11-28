/**
 * Safety rules for engine changes proposed by an AI (Gemini). The proposal is ONLY data: a list of exact-match edits to
 * files inside an allowlist. Nothing here executes the proposal; a workflow applies it on a throw-away branch, runs the
 * full test suite and opens a DRAFT pull request for a human. The strict normalizer, the router, the server, workflows,
 * dependencies and secrets are never editable by a proposal.
 */
export interface FileEdit { old: string; new: string }
export interface FileProposal { path: string; edits: FileEdit[] }
export interface EngineProposal { summary: string; files: FileProposal[] }

/** Where a proposal may write. */
export const ALLOWED = [
  /^src\/studio\/explainer\/sceneProgram\/(?!direction\/(strict|parse|advisory)\.ts$)(?!proposal\/)[A-Za-z0-9_./-]+\.(ts|tsx)$/,
  /^scripts\/glb\/[A-Za-z0-9_.-]+\.py$/,
];
/** Never, even inside the allowed folders: the security boundary and everything that holds or moves secrets. */
export const FORBIDDEN = [/strict\.ts$/, /parse\.ts$/, /advisory\.ts$/, /\.env/, /secret/i, /\.github\//, /package(-lock)?\.json$/, /\/server\//, /\/ai\//, /node_modules/];

export const LIMITS = { files: 6, editsPerFile: 8, editBytes: 12_000, summary: 600 };

export function checkProposal(raw: unknown): { ok: true; proposal: EngineProposal } | { ok: false; reason: string } {
  const r = raw as { summary?: unknown; files?: unknown };
  if (!r || typeof r !== "object") return { ok: false, reason: "A proposta não é um objeto." };
  if (typeof r.summary !== "string" || !r.summary.trim() || r.summary.length > LIMITS.summary) return { ok: false, reason: "summary precisa ser um texto de até 600 caracteres." };
  if (!Array.isArray(r.files) || !r.files.length || r.files.length > LIMITS.files) return { ok: false, reason: `files precisa ter de 1 a ${LIMITS.files} arquivos.` };
  const files: FileProposal[] = [];
  const seen = new Set<string>();
  for (const f of r.files as Array<{ path?: unknown; edits?: unknown }>) {
    const path = typeof f?.path === "string" ? f.path : "";
    if (!path || path.includes("..") || path.startsWith("/") || path.includes("\\")) return { ok: false, reason: `Caminho inválido: "${path}".` };
    if (!ALLOWED.some((a) => a.test(path)) || FORBIDDEN.some((x) => x.test(path))) return { ok: false, reason: `O arquivo "${path}" não pode ser alterado por uma proposta.` };
    if (seen.has(path)) return { ok: false, reason: `Arquivo repetido: "${path}".` };
    seen.add(path);
    if (!Array.isArray(f.edits) || !f.edits.length || f.edits.length > LIMITS.editsPerFile) return { ok: false, reason: `"${path}" precisa de 1 a ${LIMITS.editsPerFile} edições.` };
    const edits: FileEdit[] = [];
    for (const e of f.edits as Array<{ old?: unknown; new?: unknown }>) {
      if (typeof e?.old !== "string" || typeof e?.new !== "string" || e.old.length > LIMITS.editBytes || e.new.length > LIMITS.editBytes)
        return { ok: false, reason: `Edição inválida em "${path}".` };
      if (e.old === e.new) return { ok: false, reason: `Edição sem efeito em "${path}".` };
      edits.push({ old: e.old, new: e.new });
    }
    files.push({ path, edits });
  }
  if (!files.some((f) => /\.test\.tsx?$/.test(f.path))) return { ok: false, reason: "Toda proposta precisa incluir ou alterar um arquivo de teste (*.test.ts)." };
  return { ok: true, proposal: { summary: r.summary.trim(), files } };
}

/** Applies exact-match edits to the text of a file; each `old` must occur exactly once. */
export function applyEdits(path: string, text: string, edits: FileEdit[]): string {
  let out = text;
  for (const e of edits) {
    const first = out.indexOf(e.old);
    if (first < 0) throw new Error(`${path}: o trecho a substituir não existe.`);
    if (out.indexOf(e.old, first + 1) >= 0) throw new Error(`${path}: o trecho a substituir aparece mais de uma vez; torne-o único.`);
    out = out.slice(0, first) + e.new + out.slice(first + e.old.length);
  }
  return out;
}
