import { sceneDuration, wordTimings, words, type ExplainerScene } from './plan';

export function storyboardSpans(scene: ExplainerScene, duration = sceneDuration(scene)) {
  if (!scene.shots?.length) return [];
  const wordsAt = wordTimings(scene);
  let offset = 0;
  const starts = scene.shots.map((shot, i) => {
    const start = i === 0 ? 0 : wordsAt[offset]?.start ?? duration;
    offset += words(shot.text).length;
    return Math.min(start, duration);
  });
  return scene.shots.map((shot, i) => ({
    shot, start: starts[i]!, end: starts[i + 1] ?? duration,
  }));
}

export function storyboardShotAt(scene: ExplainerScene, local: number, duration: number) {
  const spans = storyboardSpans(scene, duration);
  return spans.find(span => local < span.end) ?? spans.at(-1);
}

export function allEditorialShots(scene: ExplainerScene) {
  return scene.shots?.length ? scene.shots : [scene];
}
