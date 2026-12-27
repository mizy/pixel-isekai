// Cleanup may call third-party ports. Each owner gets one attempt even if a
// sibling fails, and the caller sees every failure after the last attempt.
export function releaseAll(message: string, ...steps: (() => void)[]) {
  const errors: unknown[] = [];
  for (const release of steps) {
    try { release(); } catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, message);
}
