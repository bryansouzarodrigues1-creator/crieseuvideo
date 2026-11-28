import { describe, expect, it } from "vitest";
import { applyEdits, checkProposal } from "./guard";

const edit = { old: "a", new: "b" };
const ok = (path: string) => checkProposal({ summary: "x", files: [{ path, edits: [edit] }, { path: "src/studio/explainer/sceneProgram/x.test.ts", edits: [edit] }] });

describe("engine proposal guard", () => {
  it("accepts engine files and GLB generators, with a test file", () => {
    expect(ok("src/studio/explainer/sceneProgram/stage3d.ts").ok).toBe(true);
    expect(ok("src/studio/explainer/sceneProgram/direction/guide.ts").ok).toBe(true);
    expect(ok("scripts/glb/gerar_pack_cotidiano.py").ok).toBe(true);
  });
  it("never lets a proposal touch the strict normalizer, parser, router, server, workflows, deps or secrets", () => {
    for (const p of [
      "src/studio/explainer/sceneProgram/direction/strict.ts",
      "src/studio/explainer/sceneProgram/direction/parse.ts",
      "src/studio/explainer/sceneProgram/direction/advisory.ts",
      "src/studio/explainer/sceneProgram/proposal/guard.ts",
      "src/studio/ai/router.ts",
      "src/studio/server/directionService.ts",
      ".github/workflows/direction-live-proof.yml",
      "package.json",
      ".env",
      "src/studio/explainer/sceneProgram/../ai/router.ts",
      "/etc/passwd",
    ])
      expect(ok(p).ok, p).toBe(false);
  });
  it("requires a test, bounded size and unique files", () => {
    expect(checkProposal({ summary: "x", files: [{ path: "src/studio/explainer/sceneProgram/stage3d.ts", edits: [edit] }] }).ok).toBe(false);
    expect(checkProposal({ summary: "", files: [] }).ok).toBe(false);
    expect(checkProposal({ summary: "x", files: [{ path: "src/studio/explainer/sceneProgram/a.test.ts", edits: [{ old: "a", new: "a" }] }] }).ok).toBe(false);
    const big = { old: "a", new: "x".repeat(20000) };
    expect(checkProposal({ summary: "x", files: [{ path: "src/studio/explainer/sceneProgram/a.test.ts", edits: [big] }] }).ok).toBe(false);
  });
  it("applies an edit only when its text occurs exactly once", () => {
    expect(applyEdits("f", "um dois três", [{ old: "dois", new: "2" }])).toBe("um 2 três");
    expect(() => applyEdits("f", "a a", [{ old: "a", new: "b" }])).toThrow(/mais de uma vez/);
    expect(() => applyEdits("f", "abc", [{ old: "z", new: "b" }])).toThrow(/não existe/);
  });
});
