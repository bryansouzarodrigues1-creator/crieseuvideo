/**
 * Advisory checks: problems the model should fix if it can (framing, facing, occlusion), but that must never make a whole
 * generation fail. While a repair round is still available the problems are sent back to the model (the measured reason
 * of askStructured); on the FINAL round they are accepted and kept as warnings. Hard errors (strict parser, compiler,
 * engine limits) are not advisory: they always reject. Stateless: it depends only on `info.final` given by askStructured,
 * so a hard error in an earlier round can never use up the repair chance of the advisory checks.
 */
export function advisory<P>(
  check: ((program: P) => string[]) | undefined,
  sink?: (problems: string[]) => void,
): (program: P, info?: { final: boolean }) => string[] {
  return (program, info) => {
    const problems = check?.(program) ?? [];
    if (!problems.length) return [];
    if (!info?.final) return problems;
    sink?.(problems);
    return [];
  };
}
