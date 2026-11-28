/** Script → sentences with narration-like durations. Pure (no server imports): the panel and the service must agree. */
import { splitSceneSentences } from "./sceneScript";
import type { ProgramSource } from "../score";

/** About 2.6 spoken words per second plus a breath, kept between 4 and 9 s per sentence (a 6-sentence script ≈ 30–50 s). */
export const sentenceSeconds = (text: string) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(4, Math.min(9, Math.round((words / 2.6 + 1.5) * 2) / 2));
};

export function sourcesFromScript(script: string): ProgramSource[] {
  const sentences = splitSceneSentences(script);
  if (sentences.length < 1 || sentences.length > 10) throw new Error("Use de 1 a 10 frases ou linhas.");
  if (sentences.some((s) => s.length < 12 || s.length > 350)) throw new Error("Cada frase precisa ter de 12 a 350 caracteres.");
  return sentences.map((text, i) => ({ sourceId: `s${i + 1}`, text, duration: sentenceSeconds(text) }));
}
