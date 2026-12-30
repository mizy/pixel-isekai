import { sampleCreature, creaturePose } from '../../../../src/animation/index.ts';
import { creatureId } from '../../../../src/data/index.ts';
import { decode } from '../../../../tools/replay/decoder.mjs';

export function previewTarget(dir, reach) {
  const d = reach?.preview ?? 0;
  return { x: dir === 'left' ? -d : dir === 'right' ? d : 0, y: dir === 'up' ? -d : dir === 'down' ? d : 0 };
}
function checkImage({ rig, image }) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const c = canvas.getContext('2d');
  c.drawImage(image, 0, 0);
  const pixels = c.getImageData(0, 0, image.width, image.height).data;
  for (const [name, r] of Object.entries(rig.parts)) {
    if (r.x + r.width > canvas.width || r.y + r.height > canvas.height) throw Error('Cropped part ' + name);
    let ink = 0;
    for (let y = 0; y < r.height; y++)
      for (let x = 0; x < r.width; x++) {
        if (!pixels[((r.y + y) * canvas.width + r.x + x) * 4 + 3]) continue;
        if (!x || !y || x === r.width - 1 || y === r.height - 1)
          throw Error('Missing transparent gutter ' + name);
        ink++;
      }
    if (!ink) throw Error('Empty part ' + name);
  }
}
export function auditCreature(item) {
  checkImage(item.skin);
  const { rig } = item.skin;
  let checks = 0,
    maxError = 0;
  const sample = (pose) => {
    const nodes = sampleCreature(rig, pose);
    for (const n of nodes) {
      if (
        ![n.x, n.y, n.rotation].every(Number.isFinite) ||
        (n.bone.id === 'root' && (n.x || n.y || n.rotation))
      )
        throw Error('Unstable ' + n.bone.id);
    }
    if (
      rig.reach &&
      pose.clip === 'attack' &&
      Math.abs(pose.frame / (rig.clips.find((c) => c.id === 'attack').frames - 1) - 0.75) < 1e-6
    ) {
      const tip = nodes.find((n) => n.bone.id === rig.reach.tip);
      const err = Math.hypot(tip.x - pose.target.x, tip.y - pose.target.y);
      if (err > 0.1) throw Error('Unreachable lock ' + err);
      maxError = Math.max(err, maxError);
    }
    checks++;
  };
  for (const c of rig.clips)
    for (const dir of ['down', 'right', 'left', 'up']) {
      const target = previewTarget(dir, rig.reach);
      for (let f = 0; f < c.frames - (c.loop ? 0 : 0.5); f += 0.5)
        sample({ dir, frame: f, clip: c.id, target });
      if (c.id === 'attack') sample({ dir, frame: 0.75 * (c.frames - 1), clip: c.id, target });
    }
  const hits = [], motions = new Map();
  if (item.duel) {
    const r = decode(item.duel);
    const direct = new Set(item.duel.events
      .filter(e => e.actor === 1 && e.target === 0 && e.kind === 'hit' && e.value > 0).map(e => e.tick));
    let hp = r.seek(0)[0].hp;
    for (let tick = 0; tick < item.duel.frames.length; tick++) {
      const units = r.seek(tick), [hero, enemy] = units;
      if (creatureId(enemy) !== item.kind) throw Error('Wrong replay creature');
      const pose = creaturePose(rig, enemy, tick / item.duel.hz);
      sample(pose);
      if (!motions.has(pose.clip)) motions.set(pose.clip, tick);
      for (const actor of units) {
        if (!actor.echo || actor.hp <= 0) continue;
        if (creatureId(actor) !== item.kind || actor.fieldBoss) throw Error('Wrong replay echo');
        const echo = creaturePose(rig, actor, tick / item.duel.hz);
        sample(echo);
        if (!motions.has(echo.clip)) motions.set(echo.clip, tick);
      }
      // Only count a committed strike from the reviewed actor. A summoned
      // guard can damage the same player without proving a boss contact.
      if (hero.hp < hp && direct.has(tick)) hits.push({ tick, damage: hp - hero.hp, clip: pose.clip });
      hp = hero.hp;
    }
    if (!hits.length) throw Error('No hit in duel ' + item.id);
  }
  return { id: item.id, actions: rig.clips.length, checks, hits, motions: Object.fromEntries(motions),
    maxError: rig.reach ? maxError : null };
}
