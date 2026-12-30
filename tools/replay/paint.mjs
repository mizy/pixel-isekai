import { paintProtection, paintBattleArc, WORLD_ACTOR_SCALE } from '../../src/scenes/index.ts';
import { paintPhysicalBodies, paintProjectiles } from '../../src/effects/index.ts';
import { exitTrack } from './departures.mjs';
import { residentCell, creatureSkin as findSkin } from '../../src/assets/index.ts';
import {
  drawActor,
  sampleStrike,
  battlePose,
  createCastFrames,
  sampleActorRig,
  paintBladeTrail,
  paintPounce,
  paintKnightThrust,
  paintMonsterAction,
  paintDeparture,
} from '../../src/animation/index.ts';
import { KICK_SECONDS, clothingLook, readKit, WEAPON_BY_ID, weaponStage, strikeFeedback } from '../../src/data/index.ts';
import { cameraImpulse } from '../../src/graphics/index.ts';
import { targetCenterY } from '../../src/combat/index.ts';
import { strikeTrack, motion, swingArt, impactArt } from './strikes.mjs';

function ground(map) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const p = tile.getContext('2d');
  p.fillStyle = '#1d3338';
  p.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 64; j++) {
    const x = (j % 8) * 16,
      y = (j >> 3) * 16;
    p.fillStyle = ['#294346', '#294144', '#2b4548', '#284243'][(j * 31 + (j >> 2)) % 4];
    p.fillRect(x, y, 15.6, 15.6);
    p.fillStyle = '#395251';
    p.fillRect(x + 1, y, 14, 1);
    p.fillStyle = '#243f42';
    p.fillRect(x + 2 + ((j * 19) % 8), y + 3 + ((j * 13) % 10), 4, 1);
    if (j % 7 === 0) {
      p.fillStyle = '#526b56';
      p.fillRect(x + 1, y + 2, 3, 2);
      p.fillRect(x + 4, y + 1, 2, 1);
    }
  }
  let pattern;
  return (c) => {
    c.fillStyle = pattern ??= c.createPattern(tile, 'repeat');
    c.fillRect(0, 0, map.width, map.height);
    c.strokeStyle = '#708475';
    c.lineWidth = 2;
    c.strokeRect(2, 2, map.width - 4, map.height - 4);
    function wall(x, y, w, h) {
      c.fillStyle = '#162831';
      c.fillRect(x, y, w, h);
      c.fillStyle = '#516464';
      c.fillRect(x + 1, y + 1, w - 2, h - 6);
      c.fillStyle = '#82918a';
      c.fillRect(x + 1, y + 1, w - 2, 2);
      c.fillStyle = '#394a50';
      for (let i = 16; i < h - 5; i += 16) c.fillRect(x + 1, y + i, w - 2, 1);
    }
    for (const rect of map.walls) wall(...rect);
    const inverse = c.getTransform().inverse();
    const lo = inverse.transformPoint({ x: 0, y: 0 }),
      hi = inverse.transformPoint({ x: c.canvas.width, y: c.canvas.height });
    map.cells.forEach((row, j) => {
      if (j * 16 < lo.y - 16 || j * 16 > hi.y) return;
      for (let i = Math.max(0, Math.floor(lo.x / 16)); i < row.length && i * 16 <= hi.x; i++)
        if (row[i] === '#') wall(i * 16, j * 16, 16, 16);
    });
  };
}

export function painter(canvas, assets, data, colors, reader, creatureSkin) {
  const c = canvas.getContext('2d'),
    { map, hz, events } = data;
  const floor = ground(map);
  const exits = exitTrack(data, reader, id =>
    creatureSkin?.kind === id ? creatureSkin : findSkin(assets.sprites, id)
  );
  const clothing = data.roster.map(m => m.npc ? undefined : clothingLook(readKit(m.gear?.kit)));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const recorded = data.keys.includes('attackElapsed');
  const track = recorded ? null : strikeTrack(data, reader, targetCenterY);
  const castFrame = createCastFrames();
  const effects = new Map();
  for (const e of events)
    if (e.kind === 'arc' || e.kind === 'shake' || e.kind === 'kick') {
      if (!effects.has(e.tick)) effects.set(e.tick, []);
      effects.get(e.tick).push(e);
    }
  const markers = new Map();
  for (const e of events)
    if (['hit', 'crit', 'heal', 'phase'].includes(e.kind)) {
      if (!markers.has(e.tick)) markers.set(e.tick, []);
      markers.get(e.tick).push(e);
    }
  function label(text, x, y, color, size = 10) {
    c.font = 'bold ' + size + 'px system-ui';
    c.textAlign = 'center';
    c.lineWidth = 2;
    c.strokeStyle = '#09151e';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  function draw(position, units, view, tail = 0) {
    const tick = Math.floor(position);
    const { clientWidth: w, clientHeight: h } = canvas,
      dpr = devicePixelRatio;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const { scale: s, x, y, follow } = view;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#101c25';
    c.fillRect(0, 0, w, h);
    c.translate(w / 2 - s * x, h / 2 - s * y);
    c.scale(s, s);
    const legacy = recorded ? null : track(position, units);
    const frame = data.frames[tick];
    const clock = frame.clock ?? tick;
    const elapsed = clock + (position - tick) * ((data.frames[tick + 1]?.clock ?? clock + 1) - clock) + tail;
    const time = elapsed / hz;
    const kicks=new Map();
    const arcs = [],
      shakes = [],
      trails = new Set();
    if (recorded)
      for (let i = Math.max(0, tick - hz); i <= tick; i++) {
        for (const e of effects.get(i) ?? []) {
          const age = (elapsed - (data.frames[i].clock ?? i)) / hz;
          if (e.kind === 'kick' && age < KICK_SECONDS) kicks.set(e.actor,age/KICK_SECONDS);
          if (e.kind === 'arc' && age < e.value.maxT)
            arcs.push({ ...e.value, t: e.value.maxT - age, id: e.actor });
          if (e.kind === 'shake' && age < e.value.seconds && (follow == null || e.actor === follow || e.target === follow))
            shakes.push({ ...e.value, age });
        }
      }
    if (!reduced.matches) {
      let dx = 0,
        dy = 0;
      for (const cue of shakes) {
        const p = cameraImpulse(cue.angle, cue.magnitude, cue.seconds, cue.age);
        if (Math.hypot(p.x, p.y) > Math.hypot(dx, dy)) {
          dx = p.x;
          dy = p.y;
        }
      }
      if (legacy)
        for (const hit of legacy.hits) {
          if (follow != null && hit.actor !== follow && hit.target !== follow) continue;
          const profile = strikeFeedback(hit.stage, hit.critical);
          const p = cameraImpulse(hit.angle, profile.magnitude, profile.seconds, hit.age / hz);
          if (p.x * p.x + p.y * p.y > dx * dx + dy * dy) {
            dx = p.x;
            dy = p.y;
          }
        }
      c.translate(dx, dy);
    }
    floor(c);
    const live = units.filter((m) => m.hp > 0);
    const ordered = [...live, ...exits.sample(tick, elapsed)].sort((a, b) => a.y - b.y);
    for (const m of ordered) {
      if (!('hp' in m)) {
        paintDeparture(c, assets.sprites, m, 0, 0, creatureSkin);
        continue;
      }
      c.save();
      const offset = legacy?.recoil.get(m.id);
      if (offset) c.translate(offset.x, offset.y);
      const color = colors.get(m.team);
      if (m.kind === 'forest_wolf') paintPounce(c, m);
      if (m.kind === 'human') {
        const move = legacy?.attacks.get(m.id);
        const weapon = Object.hasOwn(WEAPON_BY_ID, m.weapon) ? WEAPON_BY_ID[m.weapon] : undefined;
        const actor = m.npc ? residentCell(assets.actors, { id: m.type.slice(4), portrait: m.portrait }) : 0;
        const attack =
          !recorded && move
            ? sampleStrike(
                (position - move.start) / hz,
                (move.contact - move.start) / hz,
                (move.end - move.start) / hz,
                move.stage,
                move.confirmed,
                move.critical,
              )
            : {};
        const pose = recorded
          ? {
              sheets: assets.actors,
              ...battlePose(
                { ...m, attackHitAt: m.hitAt },
                {
                  time,
                  weapon: weapon?.id,
                  starStaff: m.starStaff,
                  clothing: clothing[m.id],
                  sprint: true,
                  castFrame,
                  kick: kicks.get(m.id),
                  jump: m.leap ?? undefined,
                  dash: m.dash ?? undefined,
                  hit:
                    m.contactAt == null
                      ? null
                      : { elapsed: m.contactAt, angle: m.angle, critical: m.critical, freeze: m.credit },
                  pending: m.pending ? { t: m.remaining, windup: m.windup } : null,
                  defense: m.defense ? { kind: m.defense, progress: m.defenseProgress } : undefined,
                },
              ),
            }
          : {
              sheets: assets.actors,
              dir: m.dir,
              time,
              phase: m.phase,
              stride: m.animT,
              moving: m.moving,
              weapon: weapon?.id,
              clothing: clothing[m.id],
              stage: move?.stage,
              aimAngle: move?.angle,
              flash: m.flashT > 0,
              hurt: Math.min(1, m.hurtT * 5),
              ...attack,
            };
        const live =
          (recorded ? m.attackT > 0 : move) &&
          weapon &&
          assets.actors &&
          sampleActorRig(assets.actors, actor, pose, m, WORLD_ACTOR_SCALE)?.live;
        drawActor(c, actor, m.x, m.y, pose, WORLD_ACTOR_SCALE);
        paintProtection(c, m, time, 0, 0, live?.chest);
        if (live?.tip) {
          const trail = arcs.find((a) => a.id === m.id && a.kind === 'blade');
          if (weapon.family === 'sword' && (!recorded || trail)) {
            paintBladeTrail(c, live, pose.stage === 2 ? '#ffc364' : (trail?.accent ?? weapon.accent));
            trails.add(m.id);
          }
        } else if (!recorded && move && weapon) {
          swingArt(c, m, motion(move, position, weapon, weaponStage(weapon, move.stage)), weapon.family, color);
        }
      } else {
        if (m.fieldBoss==='broken_thread_knight'&&m.hp>0) paintKnightThrust(c,m);
        paintMonsterAction(c, assets.sprites, m, {
          camX: 0,
          camY: 0,
          width: map.width,
          height: map.height,
          time,
          night: 0,
        }, creatureSkin);
      }
      c.restore();
    }
    const previous = data.frames[tick - 1]?.shots ?? [];
    const shots = data.frames[tick].shots.map(([x, y, kind, id, vx, vy, element], i) => {
      const last = previous[i];
      const owner = units[id].kind === 'human' ? 'player' : 'enemy';
      return {
        x,
        y,
        kind,
        owner,
        element: element === 'ice' ? 'ice' : 'fire',
        vx: vx ?? (last ? x - last[0] : 1),
        vy: vy ?? (last ? y - last[1] : 0),
      };
    });
    if(frame.props) {
      const next=data.frames[tick+1]?.props;
      paintPhysicalBodies(c,frame.props.map(s=>{
        const to=next?.find(n=>n.id===s.id);
        if(!to)return s;
        const f=position-tick;
        return {...s,x:s.x+(to.x-s.x)*f,y:s.y+(to.y-s.y)*f,z:s.z+(to.z-s.z)*f};
      }),0,0,time);
    }
    paintProjectiles(c, shots, time, 0, 0, false);
    if (recorded) {
      for (const a of arcs) if (a.kind !== 'blade' || !trails.has(a.id)) paintBattleArc(c, a);
    } else for (const hit of legacy.hits) impactArt(c, hit);
    const placed = [];
    const screenTop = view.y - canvas.clientHeight / (2 * s) + 2;
    // Place the name and bar as a single block. Large sprites can hide the next row.
    const labels = live.map((m) => {
      const boss = m.kind === 'goblin_king';
      const top = m.y - (boss ? 71 : m.kind === 'human' ? 39 : 32);
      return { m, top, width: boss ? 42 : 24 };
    });
    const size = Math.max(8, 10 / s);
    for (const { m, top, width } of labels.sort((a, b) => b.top - a.top)) {
      const color = colors.get(m.team);
      // In the studio the suffix is the copied weapon, not the actor's name.
      const showName = m.id === follow || live.length <= 5;
      const text = !showName ? '' : m.fieldBoss && m.imitation ? m.name : m.name.split('·').at(-1);
      const w = Math.max(width, text.length * size);
      const h = text ? size + 10 : 7;
      let y = top;
      let lx = m.x;
      if (live.length < 25) {
        for (const p of placed) {
          if (Math.abs(p.x - m.x) < (w + p.w) / 2 + 3 && y > p.y - p.h && y - h < p.y) y = p.y - p.h;
        }
        if (y - h < screenTop && top >= screenTop) {
          y = Math.max(top, screenTop + h);
          const sign = m.x < view.x ? -1 : 1;
          for (const p of placed)
            if (Math.abs(p.x - lx) < (w + p.w) / 2 + 3 && y > p.y - p.h && y - h < p.y)
              lx = p.x + sign * ((w + p.w) / 2 + 4);
        }
        placed.push({ x: lx, y, w, h });
        placed.sort((a, b) => b.y - a.y);
      }
      c.fillStyle = '#101924';
      c.fillRect(lx - width / 2 - 1, y - 1, width + 2, 5);
      c.fillStyle = color;
      c.fillRect(lx - width / 2, y, (width * m.hp) / m.maxHp, 3);
      if (text) label(text, lx, y - 4, color, size);
    }
    for (let i = Math.max(0, tick - 30); i <= tick; i++)
      for (const e of markers.get(i) ?? []) {
        const a = units[e.kind === 'phase' ? e.actor : e.target],
          heal = e.kind === 'heal';
        const age = position - i + tail;
        if (age >= 31) { c.restore(); continue; }
        c.save();
        c.globalAlpha = Math.min(1, (31 - age) / 11);
        const sign = a.x >= units[e.actor].x ? 1 : -1;
        const yy = Math.max(screenTop + 13, a.y - 18 - Math.sqrt(age) * 3.4);
        let xx = a.x + sign * (20 + age * 0.35);
        for (const block of placed)
          if (yy > block.y - block.h && yy < block.y + 15 && Math.abs(xx - block.x) < block.w / 2 + 12)
            xx = block.x + sign * (block.w / 2 + 12);
        label(
          e.kind === 'phase' ? '阶段 ' + e.value : (heal ? '+' : '−') + e.value,
          xx,
          yy,
          heal ? '#77f3a4' : e.kind === 'crit' ? '#ffd266' : '#fff3e3',
          (e.kind === 'crit' ? 13 : 10) + 3 * Math.max(0, 1 - age / 7),
        );
        c.restore();
      }
  }
  return Object.assign(draw, { tail: exits.tail });
}
