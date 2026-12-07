// Cache decoded synthesis by project, account, voice and scene text. Reopening a
// project can reuse audio on the same device without another request to Gemini.
import type { EditorialBatch } from "./editorialBatch";
import type { EditorialStyle } from "./editorialDirection";
import { assembleEditorialNarration } from "./editorialNarration";
import type { ExplainerPlan } from "./plan";

export const NARRATION_VOICES = [
  { id: "Algieba", label: "Masculina suave" },
  { id: "Charon", label: "Masculina informativa" },
  { id: "Puck", label: "Masculina animada" },
  { id: "Kore", label: "Feminina firme" },
  { id: "Aoede", label: "Feminina leve" },
] as const;
export type NarrationVoice = (typeof NARRATION_VOICES)[number]["id"];

export function preferredNarrationVoice(style: EditorialStyle): NarrationVoice {
  if (style === "story") return "Algieba";
  if (style === "advertising") return "Puck";
  if (style === "science") return "Aoede";
  if (style === "finance") return "Kore";
  return "Charon";
}

async function narrationCacheKey(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const id = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  return "/__voice/" + id;
}

export async function buildEditorialVoiceTrack({
  context,
  plan,
  batch,
  token,
  userId,
  voice,
  onProgress,
}: {
  context: BaseAudioContext;
  plan: ExplainerPlan;
  batch: EditorialBatch;
  token: string;
  userId: string;
  voice: NarrationVoice;
  onProgress: (scene: number) => void;
}) {
  const cache =
    typeof caches !== "undefined"
      ? await caches.open("crieseuvideo-gemini-voice-v1").catch(() => null)
      : null;
  const clips: AudioBuffer[] = [];
  for (const [index, scene] of plan.scenes.entries()) {
    onProgress(index + 1);
    const cacheKey = await narrationCacheKey(
      JSON.stringify([userId, batch.billingId, voice, scene.text]),
    );
    const cached = await cache?.match(cacheKey).catch(() => undefined);
    let bytes: ArrayBuffer;
    if (cached) {
      bytes = await cached.arrayBuffer();
    } else {
      const response = await fetch("/api/ai/narrate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          text: scene.text,
          voice,
          commercial: {
            projectId: batch.billingId,
            fullScript: batch.script,
            scene: index + 1,
            engine: batch.engine,
            aspect: batch.aspect,
          },
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(typeof result.error === "string" ? result.error : "Falha ao gerar a voz.");
      }
      bytes = await response.arrayBuffer();
    }

    const buffer = await context.decodeAudioData(bytes.slice(0));
    if (!cached && cache) {
      await cache.put(cacheKey, new Response(bytes)).catch(() => {});
    }
    clips.push(buffer);
  }
  const timed = assembleEditorialNarration(plan, clips, context);
  return { audio: timed.track, plan: timed.plan };
}
