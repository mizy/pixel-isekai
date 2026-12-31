import { createAdventureTrial, world, data as D } from './rules.mjs';

// Only world construction asks for static surfaces. Simulate no frames and never install a DOM in the caller.
function surface() {
  const canvas = { width: 1, height: 1, getContext: () => ctx };
  const noop = () => {};
  const ctx = {
    canvas,
    drawImage: noop,
    fillRect: noop,
    clearRect: noop,
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    rotate: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    transform: noop,
    setTransform: noop,
  };
  return canvas;
}
function assets() {
  const roomArt = Object.fromEntries(Object.keys(D.INTERIORS).map((key) => [key, {}]));
  return {
    tileset: { naturalWidth: 128 },
    roomArt,
    env: null,
    atelier: Object.fromEntries(
      Object.entries(world.ATELIER_ART_SOURCES).map(([k, v]) => [
        k,
        { ...v, naturalWidth: v.width, naturalHeight: v.height },
      ]),
    ),
  };
}
export function withAdventure(text, seed, run, cue) {
  if ('document' in globalThis || 'window' in globalThis) throw Error('Use an isolated Node process');
  let trial;
  try {
    globalThis.document = { createElement: surface };
    globalThis.window = { document: globalThis.document };
    trial = createAdventureTrial(text, seed, assets(), surface().getContext(), cue);
    return run(trial);
  } finally {
    try {
      trial?.dispose();
    } finally {
      delete globalThis.window;
      delete globalThis.document;
    }
  }
}
