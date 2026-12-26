import { load } from './load.mjs';
const { createCpuArena, createGpuArena, createPool } = await load('memory');
export async function run(scenario) {
  const arena = createCpuArena(256);
  const pool = createPool(arena, 1);
  const other = createPool(createCpuArena(256), 1);
  const first = pool.acquire(),
    second = other.acquire();
  switch (scenario) {
    case 'reuse': {
      pool.release(first);
      const replacement = pool.acquire();
      return {
        staleAccepted: pool.has(first),
        otherPoolAccepted: other.has(first),
        doubleFree: pool.release(first),
        replacementValid: pool.has(replacement),
      };
    }
    case 'reset':
      arena.reset();
      return { oldHandleValid: pool.has(first), otherArenaValid: other.has(second) };
    case 'exhaustion': {
      const next = pool.acquire();
      return { overwroteLiveSlot: !pool.has(first) || next?.slot === first.slot, reported: next === null };
    }
    case 'inFlight': {
      const gpu = createGpuArena({ size: 256, destroy() {} }, 256);
      const slice = gpu.acquire(256);
      let done;
      const completion = new Promise((resolve) => {
        done = resolve;
      });
      const retired = slice.release(completion);
      const early = gpu.acquire(256);
      done();
      await retired;
      const next = gpu.acquire(256);
      const reusableAfterCompletion = next?.offset === slice.offset;
      await next?.release(Promise.resolve());
      gpu.dispose();
      return { reusedBeforeCompletion: !!early, reusableAfterCompletion };
    }
    case 'layout': {
      const a = arena.column(Uint8Array, 3),
        b = arena.column(Float32Array, 4, 16);
      let boundsChecked = false;
      try {
        arena.column(Int32Array, 1000);
      } catch (e) {
        boundsChecked = e instanceof RangeError;
      }
      return {
        aligned: b.byteOffset % 16 === 0,
        overlaps: a.byteOffset + a.byteLength > b.byteOffset,
        boundsChecked,
      };
    }
    default:
      throw Error(scenario);
  }
}
