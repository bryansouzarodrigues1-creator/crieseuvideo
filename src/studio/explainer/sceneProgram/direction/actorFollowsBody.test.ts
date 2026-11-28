import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadProgramModels } from "../modelAssets";
import type { ProgramSource } from "../score";
import { SceneProgram3D } from "../stage3d";
import { compileDirectionDetailed } from "./direction";
import { parseDirection } from "./parse";
import live from "./fixtures/live-run-46195490412.json";

const fromDisk = (async (url: string) => {
  const b = readFileSync(path.resolve(__dirname, "../../../../../public", String(url).replace(/^\//, "")));
  return new Response(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}) as unknown as typeof fetch;

// Durations of the real run (a 45 s story of six sentences).
const sources: ProgramSource[] = [7, 8, 8, 8, 7, 7].map((duration, i) => ({ sourceId: `s${i + 1}`, text: `s${i + 1}`, duration }));

describe("actor poses follow where the actor IS (real Gemini run 46195490412)", () => {
  it("the manager poses after turning and moving: no frame of the exported video misses a hand target", async () => {
    const { program } = compileDirectionDetailed(parseDirection(live, sources), sources);
    const stage = new SceneProgram3D(program, sources, await loadProgramModels(program, fromDisk), "technical");
    try {
      let worst = 0;
      for (let t = 0; t < 45; t += 1 / 12) {
        stage.update(t);
        worst = Math.max(worst, (stage as unknown as { maxIKError: number }).maxIKError);
      }
      expect(worst).toBeLessThanOrEqual(0.025);
    } finally {
      stage.dispose();
    }
  });
});
