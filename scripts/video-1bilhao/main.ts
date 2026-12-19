/* eslint-disable @typescript-eslint/no-explicit-any -- QA page publishes a small API on window for Playwright */
import * as THREE from "three";
import { compileDirectionDetailed } from "@/studio/explainer/sceneProgram/direction/direction";
import { SceneProgram3D } from "@/studio/explainer/sceneProgram/stage3d";
import { loadProgramModels } from "@/studio/explainer/sceneProgram/modelAssets";
import { normalizeSceneProgram } from "@/studio/explainer/sceneProgram/score";
import { UM_BILHAO, sourcesFor } from "@/studio/explainer/sceneProgram/demo/umBilhao";

const canvas = document.getElementById("c") as HTMLCanvasElement;
let renderer: THREE.WebGLRenderer, stage: SceneProgram3D, total = 0, W = 720, H = 1280;
(window as any).__v = {
  async load(speech: number[], w: number, h: number) {
    W = w; H = h;
    const sources = sourcesFor(speech);
    const { program, report } = compileDirectionDetailed(UM_BILHAO, sources);
    const norm = normalizeSceneProgram(program, sources);
    const models = await loadProgramModels(norm);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    stage = new SceneProgram3D(norm, sources, models);
    total = sources.reduce((t, s) => t + s.duration, 0);
    const starts: number[] = []; let acc = 0;
    for (const s of sources) { starts.push(+acc.toFixed(3)); acc += s.duration; }
    return { total, starts, nodes: norm.nodes.length, report: JSON.parse(JSON.stringify({ ...report, climb: undefined })) };
  },
  frame(t: number, q = 0.93) {
    stage.render(renderer, Math.max(0, Math.min(total - 0.001, t)), W, H);
    return canvas.toDataURL("image/jpeg", q).split(",")[1];
  },
};
(window as any).__ready = true;
