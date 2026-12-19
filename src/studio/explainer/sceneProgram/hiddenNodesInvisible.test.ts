import { describe, expect, it } from "vitest";
import { compileDirection, type Direction } from "./direction/direction";
import { normalizeSceneProgram, type ProgramSource } from "./score";
import { SceneProgram3D } from "./stage3d";

const sources: ProgramSource[] = [{ sourceId: "s1", text: "A caixa aparece e some.", duration: 4 }];
const direction: Direction = {
  version: 1,
  background: "#EEF1F5",
  cast: [
    { id: "chao", kind: "mesh", geometry: { shape: "box", size: [40, 0.2, 40] }, position: [0, -0.1, 0], color: "#C9D6DF" },
    { id: "caixa", kind: "mesh", hidden: true, geometry: { shape: "box", size: [1, 1, 1] }, position: [0, 0.5, 0], color: "#EF4444" },
  ],
  scenes: [
    {
      sourceId: "s1",
      shot: { subjects: ["chao", "caixa"], azimuth: 0.2, elevation: 0.15, distance: 1.2 },
      verbs: [
        { do: "appear", node: "caixa", at: [0.2, 0.5] },
        { do: "vanish", node: "caixa", at: [0.7, 0.9] },
      ],
    },
  ],
};

describe("a hidden node is not drawn at all", () => {
  it("is invisible while hidden, visible while shown, invisible again after vanishing (no stray ink dot)", () => {
    const program = normalizeSceneProgram(compileDirection(direction, sources), sources);
    const stage = new SceneProgram3D(program, sources, new Map(), "toon");
    try {
      const box = () => stage.nodes.get("caixa")!;
      stage.update(0.1);
      expect(box().visible).toBe(false);
      stage.update(2.2);
      expect(box().visible).toBe(true);
      stage.update(3.95);
      expect(box().visible).toBe(false);
      expect(stage.nodes.get("chao")!.visible).toBe(true);
    } finally {
      stage.dispose();
    }
  });
});
