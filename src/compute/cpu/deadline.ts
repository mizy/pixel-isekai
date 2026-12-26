/** At the deadline, an invalid, late or overflowing result must never be authoritative. */
export function createDeadlineResult<T>(cpu: () => T) {
  let status: 'pending' | 'received' | 'fallback' | 'closed' = 'pending';
  let value: T | undefined;
  function invalidate() {
    if (status === 'closed') return;
    value = undefined;
    status = 'fallback';
  }
  function cancel() {
    value = undefined;
    status = 'closed';
  }
  function resolve(result: T, overflow = false) {
    if (status !== 'pending') return false;
    if (overflow) invalidate();
    else {
      value = result;
      status = 'received';
    }
    return true;
  }
  function take() {
    if (status === 'closed') throw new Error('Result already consumed');
    const useCandidate = status === 'received';
    const result = value;
    cancel();
    return useCandidate ? (result as T) : cpu();
  }
  return Object.freeze({ resolve, invalidate, cancel, take });
}
