/**
 * Deterministic camera correction the engine can do by itself, so a weak model (or a busy one) never ships a safe seen
 * from behind. When a subject with a front (catalogue.front: the safe's door and dial) faces away from the camera of a
 * shot or cut, only the CAMERA azimuth is turned to look at its front: the cast, its rotation and the story are never
 * touched. Everything else (occlusion, size) stays advisory for the model.
 */
import { approvedModel } from "../modelRegistry";
import { compileSceneProgram, type ProgramShot, type ProgramSource, type SceneProgram } from "../score";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** How far from the model's yaw the camera may sit and still be a flattering three-quarter view. */
const SIDE = 0.25;

export function autoFrame(program: SceneProgram, allSources: ProgramSource[]): { program: SceneProgram; notes: string[] } {
  const sources = allSources.slice(0, program.shots.length);
  const nodes = new Map(program.nodes.map((n) => [n.id, n]));
  const frontIds = new Set(
    program.nodes.filter((n) => n.kind === "model" && n.assetId && !n.parent && approvedModel(n.assetId)?.catalogue?.front).map((n) => n.id),
  );
  if (!frontIds.size) return { program, notes: [] };
  const timeline = compileSceneProgram(program, sources);
  const notes: string[] = [];

  const shots = program.shots.map((shot): ProgramShot => {
    const span = timeline.spans.find((s) => s.sourceId === shot.sourceId);
    if (!span) return shot;
    const fixOne = <T extends { subjects: string[]; azimuth: number; endAzimuth: number }>(
      framing: T,
      phase: number,
    ): T => {
      const id = framing.subjects.find((s) => frontIds.has(s) && nodes.has(s));
      if (!id) return framing;
      const state = timeline.sample(span.start + span.duration * phase).get(id);
      if (!state || (state.scale[0] < 0.05 && state.scale[1] < 0.05)) return framing;
      const yaw = state.rotation[1];
      if (Math.abs(wrap(yaw - framing.azimuth)) <= Math.PI / 2 - 0.25) return framing;
      const delta = Math.max(-0.4, Math.min(0.4, framing.endAzimuth - framing.azimuth));
      // Keep the camera on the side it already preferred.
      const side = wrap(framing.azimuth - yaw) >= 0 ? SIDE : -SIDE;
      const azimuth = Math.round((yaw + side) * 100) / 100;
      notes.push(`${shot.sourceId}: "${id}" estava de costas para a câmera; o motor girou o azimute do plano para ${azimuth}.`);
      return { ...framing, azimuth, endAzimuth: Math.round((azimuth + delta) * 100) / 100 };
    };
    const whole = fixOne(shot, 0.35);
    const cuts = shot.cuts?.map((c) => fixOne(c, Math.min(0.95, c.from + 0.2)));
    return { ...whole, ...(cuts ? { cuts } : {}) };
  });
  return notes.length ? { program: { ...program, shots }, notes: [...new Set(notes)] } : { program, notes };
}
