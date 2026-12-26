export type Change = Readonly<{
  valid: () => boolean;
  apply: () => void;
  rollback: () => void;
}>;

// Changes capture the owner's previous value at preparation time.
// No I/O or event callbacks until the entire batch has committed.
export function createSettlements() {
  let active = false;
  function commit(changes: readonly Change[]) {
    if (active) throw new Error('Nested settlement');
    active = true;
    let started = 0;
    try {
      if (!changes.every((c) => c.valid())) return false;
      for (const change of changes) {
        started++;
        change.apply();
      }
      return true;
    } catch (error) {
      const failures = [error];
      while (started) {
        try {
          changes[--started].rollback();
        } catch (cause) {
          failures.push(cause);
        }
      }
      if (failures.length > 1) throw new AggregateError(failures, 'Settlement rollback failed');
      throw error;
    } finally {
      active = false;
    }
  }
  return Object.freeze({ commit, active: () => active });
}

// Keep validation, mutation and compensating writes together for owner-local fields.
export function replaceField<T extends object, K extends keyof T>(owner: T, key: K, next: T[K]): Change {
  const before = owner[key];
  return {
    valid: () => Object.is(owner[key], before),
    apply: () => {
      owner[key] = next;
    },
    rollback: () => {
      owner[key] = before;
    },
  };
}
