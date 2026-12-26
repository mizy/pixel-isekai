import type { PlayState } from './state';

type Key = keyof PlayState;

// Resolve commands lazily. The session is assembled once and implementations
// can be replaced without passing a mutable command table to each consumer.
export function sessionPort<const R extends readonly Key[], const W extends readonly Key[]>(
  reads: R, writes: W,
) {
  type Port = Readonly<Pick<PlayState, R[number]>> & Pick<PlayState, W[number]>;
  return (state: PlayState): Port => {
    const port = Object.create(null);
    for (const key of reads) {
      Object.defineProperty(port, key, { enumerable: true, get: () => state[key] });
    }
    function expose<K extends Key>(key: K) {
      Object.defineProperty(port, key, {
        enumerable: true,
        get: () => state[key],
        set(value: PlayState[K]) { state[key] = value; },
      });
    }
    for (const key of writes) expose(key);
    return Object.freeze(port);
  };
}
