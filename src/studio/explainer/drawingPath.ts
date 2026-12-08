export type DrawingPathCommand =
  | ['M' | 'L', number, number]
  | ['Q', number, number, number, number]
  | ['C', number, number, number, number, number, number]
  | ['Z'];
const pathArity = { M: 3, L: 3, Q: 5, C: 7, Z: 1 } as const;

export function normalizeDrawingPath(value: unknown): DrawingPathCommand[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > 32 || value[0]?.[0] !== 'M') return;
  const path: DrawingPathCommand[] = [];
  for (const command of value) {
    if (!Array.isArray(command) || !Object.hasOwn(pathArity, command[0])) return;
    if (command.length !== pathArity[command[0] as keyof typeof pathArity]) return;
    const coordinates = command.slice(1);
    if (coordinates.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 560)) return;
    path.push(command as DrawingPathCommand);
  }
  if (path.some(([op]) => op === 'L' || op === 'Q' || op === 'C')) return path;
}

export function drawingPathPoints(path: readonly DrawingPathCommand[]) {
  const points: [number, number][] = [];
  for (const command of path) {
    const [, ...coords] = command;
    for (let i = 0; i < coords.length; i += 2) points.push([coords[i]!, coords[i + 1]!]);
  }
  return points;
}

