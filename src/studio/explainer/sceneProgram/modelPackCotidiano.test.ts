import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { approvedModel, type ApprovedModelId } from './modelRegistry';
import { loadApprovedModel } from './modelAssets';

const NEW: ApprovedModelId[] = ['sedan-car-v1', 'bank-building-v1', 'laptop-v1', 'rocket-v1', 'cardboard-box-v1', 'dog-v1'];
const file = (id: ApprovedModelId) => path.resolve(__dirname, '../../../../public', approvedModel(id)!.url.replace(/^\//, ''));
const disk = (id: ApprovedModelId) => async () => {
  const bytes = readFileSync(file(id));
  return new Response(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};
const load = (id: ApprovedModelId) => loadApprovedModel(id, disk(id) as unknown as typeof fetch);
const vertexCount = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += m.geometry.getAttribute('position').count; });
  return n;
};
const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const bounds = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);

describe('pack cotidiano: six new approved GLBs with a catalogue', () => {
  it('registers them, with real byte size and vertex count equal to the audited files', async () => {
    for (const id of NEW) {
      const info = approvedModel(id)!;
      expect(info.catalogue, id).toBeTruthy();
      expect(statSync(file(id)).size, `${id} bytes`).toBe(info.bytes);
      const { gltf } = await load(id);
      expect(vertexCount(gltf.scene), `${id} vertices`).toBe(info.vertices);
      const size = bounds(gltf.scene).getSize(new THREE.Vector3());
      const [w, h, d] = info.catalogue!.size;
      expect(Math.abs(size.x - w), `${id} width`).toBeLessThan(0.06 * Math.max(1, w));
      expect(Math.abs(size.y - h), `${id} height`).toBeLessThan(0.06 * Math.max(1, h));
      expect(Math.abs(size.z - d), `${id} depth`).toBeLessThan(0.06 * Math.max(1, d));
    }
  });

  it('every catalogued part exists and really moves when turned by its default angle', async () => {
    for (const id of NEW) {
      const { gltf } = await load(id);
      for (const part of approvedModel(id)!.catalogue!.parts ?? []) {
        const node = gltf.scene.getObjectByName(part.name);
        expect(node, `${id}/${part.name}`).toBeTruthy();
        const before = bounds(node!);
        const angle = part.openAngle ?? (part.kind === 'limb' ? 0.5 : 1);
        node!.rotation[part.axis] = angle;
        node!.updateMatrixWorld(true);
        const after = bounds(node!);
        expect(before.min.distanceTo(after.min) + before.max.distanceTo(after.max), `${id}/${part.name} moved`).toBeGreaterThan(0.01);
        node!.rotation.set(0, 0, 0);
        node!.updateMatrixWorld(true);
        const again = bounds(node!);
        expect(before.min.distanceTo(again.min) + before.max.distanceTo(again.max)).toBeLessThan(1e-6);
        void AXIS;
      }
    }
  });

  it('the car: wheel radius matches the catalogue and +X really rolls the wheel forward', async () => {
    const { gltf } = await load('sedan-car-v1');
    const wheel = gltf.scene.getObjectByName('roda_1')!;
    const box = bounds(wheel);
    expect(Math.abs((box.max.y - box.min.y) / 2 - approvedModel('sedan-car-v1')!.catalogue!.wheelRadius!)).toBeLessThan(0.02);
    // The top of the wheel moves toward +Z (forward) with a positive X rotation.
    const top = new THREE.Vector3(0, 0.3, 0);
    const world = (rot: number) => { wheel.rotation.x = rot; wheel.updateMatrixWorld(true); return wheel.localToWorld(top.clone()); };
    expect(world(0.3).z).toBeGreaterThan(world(0).z);
    // wheels stay below the roof and inside the body's footprint along z
    expect(box.max.y).toBeLessThan(0.8);
  });

  it('the dog: legs pivot at the hip, inside the body, and +X swings the paw backwards', async () => {
    const { gltf } = await load('dog-v1');
    const body = bounds(gltf.scene.getObjectByName('corpo')!);
    for (const i of [1, 2, 3, 4]) {
      const leg = gltf.scene.getObjectByName('perna_' + i)!;
      const pivot = leg.getWorldPosition(new THREE.Vector3());
      expect(pivot.y, `perna_${i} pivot height`).toBeGreaterThan(body.min.y);
      expect(pivot.y).toBeLessThan(body.max.y);
      const paw = new THREE.Vector3(0, -0.2, 0);
      leg.rotation.x = 0; leg.updateMatrixWorld(true);
      const z0 = leg.localToWorld(paw.clone()).z;
      leg.rotation.x = 0.5; leg.updateMatrixWorld(true);
      expect(leg.localToWorld(paw.clone()).z, `perna_${i} swing`).toBeLessThan(z0);
    }
  });

  it('the laptop opens, the box can hold a small object, and the building is offered with its front', async () => {
    const { gltf } = await load('laptop-v1');
    const screen = gltf.scene.getObjectByName('tela')!;
    const closed = bounds(screen).getSize(new THREE.Vector3()).y;
    screen.rotation.x = -1.9; screen.updateMatrixWorld(true);
    expect(bounds(screen).getSize(new THREE.Vector3()).y).toBeGreaterThan(closed * 4);
    const box = approvedModel('cardboard-box-v1')!.catalogue!;
    expect(box.interiorFloorY).toBeGreaterThan(0);
    expect(box.interiorFloorY!).toBeLessThan(box.size[1] / 2);
    expect(approvedModel('bank-building-v1')!.catalogue!.front).toBe(true);
  });
});

import { compileDirectionDetailed } from './direction/direction';
import { directionGuide } from './direction/guide';
import { parseDirection } from './direction/parse';
import { loadProgramModels } from './modelAssets';
import { SceneProgram3D } from './stage3d';
import type { ProgramSource } from './score';

describe('pack cotidiano in a real direction', () => {
  it('is offered to the AI and works with the generic verbs (drive, open, rotatePart, move) in the real stage', async () => {
    const guide = directionGuide();
    for (const id of NEW) expect(guide).toContain(id);
    const src: ProgramSource[] = [{ sourceId: 's1', text: 'a', duration: 6 }, { sourceId: 's2', text: 'b', duration: 6 }];
    const d = parseDirection({
      version: 1, background: '#EEF1F5', mood: 'warm',
      cast: [
        { id: 'chao', kind: 'mesh', geometry: { shape: 'box', size: [60, 0.2, 60] }, position: [0, -0.1, 0], color: '#C9D6DF' },
        { id: 'carro', kind: 'model', assetId: 'sedan-car-v1', position: [0, 0, -6] },
        { id: 'notebook', kind: 'model', assetId: 'laptop-v1', position: [3, 0, 0], scale: [3, 3, 3] },
        { id: 'cao', kind: 'model', assetId: 'dog-v1', position: [-3, 0, 0], scale: [1.5, 1.5, 1.5] },
        { id: 'caixa', kind: 'model', assetId: 'cardboard-box-v1', position: [0, 0, 3] },
      ],
      scenes: [
        { sourceId: 's1', shot: { subjects: ['carro', 'notebook'], azimuth: 0.2, elevation: 0.2, distance: 1.6 },
          verbs: [{ do: 'drive', node: 'carro', by: [0, 0, 8], at: [0, 0.9] }, { do: 'open', node: 'carro', part: 'porta_motorista', at: [0.9, 1] }, { do: 'open', node: 'notebook', part: 'tela', at: [0.1, 0.6] }] },
        { sourceId: 's2', shot: { subjects: ['cao', 'caixa'], azimuth: 0.2, elevation: 0.2, distance: 1.6 },
          verbs: [{ do: 'rotatePart', node: 'cao', part: 'perna_1', to: 0.5, at: [0, 0.5] }, { do: 'open', node: 'caixa', part: 'aba_esq', at: [0, 0.5] }, { do: 'open', node: 'caixa', part: 'aba_dir', at: [0, 0.5] }] },
      ],
    }, src);
    const { program } = compileDirectionDetailed(d, src);
    const models = await loadProgramModels(program, ((u: string) => disk(NEW.find((id) => approvedModel(id)!.url === u) ?? 'sedan-car-v1')()) as unknown as typeof fetch);
    const stage = new SceneProgram3D(program, src, models, 'technical');
    stage.update(5.9);
    expect(stage.nodes.get('carro')!.position.z).toBeGreaterThan(1.5);
    expect(stage.nodes.get('notebook')!.getObjectByName('tela')!.rotation.x).toBeCloseTo(-1.9, 1);
    expect(stage.nodes.get('carro')!.getObjectByName('roda_1')!.rotation.x).toBeGreaterThan(3);
    stage.update(11.9);
    expect(stage.nodes.get('caixa')!.getObjectByName('aba_esq')!.rotation.z).toBeCloseTo(1.2, 1);
  });
});
