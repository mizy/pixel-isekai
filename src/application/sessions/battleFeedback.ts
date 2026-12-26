// Presentation ports are best effort. Keep each call independent so one broken
// effect cannot suppress another effect, a committed hit, or the next target.
export function present(effect: () => void): void {
  try {
    effect();
  } catch (error) {
    console.error('Battle feedback failed', error);
  }
}
