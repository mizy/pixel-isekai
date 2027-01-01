import { cutouts } from '../layers/creature-art.mjs';

function skeleton(bat, dir) {
  const nodes = [],
    side = dir === 'right',
    back = dir === 'up';
  function add(id, parent, x, y, z, part, angle = 0, flip = false) {
    nodes.push({ id, parent, x, y, z, part, angle, flip });
  }
  add('root', null, 0, 0, -10, 'shadow');
  add('body', 'root', 0, bat ? -14 : -6, 0, bat ? 'fur' : 'shell');
  for (const s of [-1, 1]) {
    const k = s === 1 ? 'r' : 'l',
      flip = s < 0;
    if (bat) {
      add(k + 'wing', 'body', s * 3, -1, side ? s : -2, 'wing', side ? 20 * s : 0, flip);
      add(k + 'tip', k + 'wing', s * 9, -5, side ? s : -2, 'sail', 0, flip);
    } else {
      for (let i = 0; i < 4; i++)
        add(
          k + i,
          'body',
          side ? i * 2 - 4 : s * 4,
          side ? s + 1 : i * 2 - 3,
          -4,
          'leg',
          side ? 25 * s : s * (i - 1) * 12,
          side ? i < 2 : flip,
        );
      add(
        k + 'claw',
        'body',
        side ? 4 : s * 5,
        side ? 4 * s : back ? -3 : 3,
        side ? s : back ? -2 : 3,
        'claw',
        side ? 0 : (back ? -55 : 55) * s,
        !side && flip,
      );
    }
  }
  if (!bat) {
    const z = back ? 5 : 2;
    add('tail', 'body', side ? -3 : 0, 0, z, 'tail', side ? -115 : -130);
    add('sting', 'tail', 14, 0, z, 'needle', side ? 120 : 97);
    add('tip', 'sting', 14, 0, z);
  }
  add(
    'head',
    'body',
    side ? 5 : 0,
    bat ? -2 : back ? -4 : 3,
    4,
    back ? (bat ? 'back' : 'shell') : side ? 'profile' : 'face',
  );
  if (bat)
    for (const s of [-1, 1]) add((s > 0 ? 'r' : 'l') + 'ear', 'head', s * 3, -2, 3, 'ear', s * 8, s < 0);
  return nodes;
}

function motion(bat, id, fps) {
  const loop = ['idle', 'walk'].includes(id),
    keys = [];
  const track = (bone, values, axis = 'angle', view) =>
    values.forEach((v, i) => {
      keys.push({ bone, frame: i * 4, angle: 0, x: 0, y: 0, [axis]: v, view });
    });
  const hurt = id === 'hurt',
    attack = id === 'attack',
    cast = id === 'windup',
    walk = id === 'walk';
  const lift = bat ? 2 : walk ? 0.7 : 0.3;
  track(
    'body',
    hurt
      ? [0, -2, 1, 0, 0]
      : cast
        ? [0, -1, -2, -2, -3]
        : attack
          ? [-3, -2, 1, bat ? 6 : 1, 0]
          : [0, -lift, 0, lift],
    'y',
  );
  if (bat) {
    for (const s of [-1, 1]) {
      const k = s > 0 ? 'r' : 'l';
      const wing = cast
        ? [0, -6, -10, -15, -18]
        : attack
          ? [-18, -11, 21, 50, 0]
          : hurt
            ? [0, 36, -5, 3, 0]
            : [0, -18, 0, 32];
      track(
        k + 'wing',
        wing.map((v) => v * s),
      );
      track(
        k + 'tip',
        wing.map((v, i) => (v * 0.45 + (loop ? [10, -6, -12, 4][i] : 0)) * s),
      );
      track(
        k + 'ear',
        (loop ? [0, -8, 0, 6] : [0, -8, 1, 9, 0]).map((v) => v * s),
      );
    }
  } else {
    track(
      'tail',
      cast ? [0, -5, -10, -6, 0] : attack ? [0, 10, 20, 20, 0] : loop ? [0, -8, 0, 8] : [0, -20, 5, 0, 0],
    );
    track(
      'sting',
      cast ? [0, 9, 18, 30, 40] : attack ? [40, 28, 9, 0, 0] : loop ? [0, 10, 0, -10] : [0, 15, -5, 0, 0],
    );
    for (const s of [-1, 1]) {
      const k = s > 0 ? 'r' : 'l';
      track(
        k + 'claw',
        (cast
          ? [0, -6, -10, -20, -28]
          : attack
            ? [-28, -20, 0, 13, 0]
            : loop
              ? [0, -6, 0, 5]
              : [0, 15, 5, 1, 0]
        ).map((v) => s * v),
      );
      if (walk)
        for (let i = 0; i < 4; i++)
          track(
            k + i,
            [0, 22, 0, -22].map((v) => v * s * (i % 2 ? 1 : -1)),
          );
    }
  }
  return { id, loop, fps, frames: loop ? 16 : 17, keys };
}
export function preset(form, windup) {
  if (!['bat', 'scorpion'].includes(form)) throw Error('Unknown creature form');
  const bat = form === 'bat',
    { parts, svg } = cutouts(form);
  const rig = {
    version: 1,
    density: 4,
    parts,
    views: Object.fromEntries(['down', 'right', 'up'].map((d) => [d, skeleton(bat, d)])),
    clips: Object.entries({ idle: 20, walk: 32, windup: 16 / windup, attack: 40, hurt: 16 / 0.24 }).map(
      ([id, fps]) => motion(bat, id, fps),
    ),
  };
  if (!bat) rig.reach = { base: 'tail', mid: 'sting', tip: 'tip', span: 14, preview: 18 };
  return { rig, svg };
}

export function validateCreature(rig) {
  const fail = (msg) => {
    throw Error('Creature ' + msg);
  };
  if (rig.version !== 1 || !Number.isFinite(rig.density) || rig.density <= 0) fail('density');
  for (const r of Object.values(rig.parts)) {
    if (
      ![r.x, r.y, r.width, r.height].every(Number.isSafeInteger) ||
      r.x < 0 ||
      r.y < 0 ||
      r.width <= 0 ||
      r.height <= 0 ||
      ![r.pivotX, r.pivotY].every(Number.isFinite) ||
      r.pivotX < 0 ||
      r.pivotY < 0 ||
      r.pivotX > r.width ||
      r.pivotY > r.height
    )
      fail('region');
  }
  const views = ['down', 'right', 'up', ...['se','ne','sw','nw','left'].filter(v=>rig.views[v])];
  if(Object.keys(rig.views).some(v=>!views.includes(v)))fail('direction');
  const ids = views.map((v) => {
    const known = new Map();
    for (const b of rig.views[v]) {
      if (
        !b.id ||
        known.has(b.id) ||
        ![b.x, b.y, b.z, b.angle].every(Number.isFinite) ||
        (b.id === 'root' ? b.parent !== null || b.x || b.y || b.angle : !known.has(b.parent)) ||
        (b.part !== undefined && !Object.hasOwn(rig.parts, b.part))
      )
        fail('bone ' + b.id);
      known.set(b.id, b);
    }
    if (!known.has('root') || !rig.views[v].some((b) => b.part && b.id !== 'root')) fail('empty');
    if (rig.reach) {
      const { base, mid, tip, span } = rig.reach;
      for (const [a, b] of [
        [base, mid],
        [mid, tip],
      ]) {
        const child = known.get(b);
        if (
          !Number.isFinite(rig.reach.preview) ||
          rig.reach.preview <= 0 ||
          !known.has(a) ||
          child?.parent !== a ||
          child.x !== span ||
          child.y !== 0 ||
          span <= 0
        )
          fail('chain');
      }
    }
    return known;
  });
  const names = new Set();
  for (const c of rig.clips) {
    if (
      !c.id ||
      names.has(c.id) ||
      !Number.isInteger(c.frames) ||
      c.frames < 2 ||
      c.frames > 600 ||
      !Number.isFinite(c.fps) ||
      c.fps <= 0 ||
      typeof c.loop !== 'boolean' ||
      !c.keys.length
    )
      fail('clip');
    names.add(c.id);
    const seen = new Set();
    for (const k of c.keys) {
      const key = JSON.stringify([k.view, k.bone, k.frame]);
      if (
        k.bone === 'root' ||
        seen.has(key) ||
        !Number.isInteger(k.frame) ||
        k.frame < 0 ||
        k.frame >= c.frames ||
        ![k.x, k.y, k.angle].every(Number.isFinite) ||
        (k.view === undefined
          ? !ids.every((m) => m.has(k.bone))
          : !ids[views.indexOf(k.view)]?.has(k.bone)) ||
        (rig.reach && [rig.reach.mid, rig.reach.tip].includes(k.bone) && (k.x || k.y))
      )
        fail('key ' + key);
      seen.add(key);
    }
  }
  for (const id of ['idle', 'walk', 'attack', 'windup', 'hurt']) {
    if (rig.clips.find((c) => c.id === id)?.loop !== ['idle', 'walk'].includes(id)) fail('motion ' + id);
  }
  for (const { id, loop } of rig.clips) {
    if (loop && (/^(elite|ring|slam|volley|charge|phase2|(phase2_)?(sword|staff|bow|fist))_(windup|attack)$/.test(id) ||
        ['melee_attack','charge_stop','summon','phase_roar','recovery','stagger'].includes(id)))
      fail('motion ' + id + ' must not loop');
  }
}
