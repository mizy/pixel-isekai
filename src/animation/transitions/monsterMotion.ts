import { monsterActionClock } from './actionClock';
import { creaturePose, paintCreature } from '../skeletal/creature';
import { type CreatureSkin, creatureSkin, drawMonsterSprite } from '../../assets';
import { creatureId, knightThrust, MONSTER_STRIKE, FIELD_BOSSES, WILD, wildKind, launchHeight, type Monster } from '../../data';
import { kingAction, paintHammer } from './kingAction';
import { wolfMotion } from './battle';

type Clock = Readonly<Pick<Monster, 'attackT' | 'castT' | 'hurtT'>>;
type Boss = Monster['fieldBoss'];
const { duration, contact } = MONSTER_STRIKE;
const approach = duration - contact;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

// Same foot pivot on both renderers. Positive lean moves the shoulders right.
export function monsterMotion(kind: string, dir: Monster['dir'], clock: Clock, boss?: Boss, king = false) {
  const { attackT, castT, hurtT } = clock;
  if (!(attackT > 0 || castT > 0 || hurtT > 0)) return;
  const side = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
  if (kind === 'goblin_king' && attackT > 0) {
    const force = attackT > 0.225
      ? 1 - 1.4 * smooth(clamp((attackT - 0.225) / 0.11))
      : smooth(clamp(attackT / 0.16));
    return { width: 1 + 0.07 * force, height: 1 - 0.13 * force, rotation: 0 };
  }
  const heavy = boss === 'stone_guardian' || kind === 'goblin_king' || king;
  const spring = kind === 'slime' && boss !== 'moon_water_demon';
  const timing = monsterActionClock(kind, { ...clock, fieldBoss: boss });
  const hit = Math.sin(Math.PI * timing.hit);
  if (kind === 'forest_wolf') {
    const shape = wolfMotion({ ...clock, wolfKing: king });
    return { ...shape, rotation: !attackT && !castT ? -side * hit * 0.09 : 0 };
  }
  let pressure = 0,
    lean = 0;
  const { windup } = timing;
  if (attackT > 0 && windup) {
    // 6–8 carry the windup into the swing. Only 9 absorbs the landing.
    const swing = smooth(clamp((duration - attackT) / approach));
    const land = smooth(clamp(1 - attackT / contact));
    pressure =
      (1 - swing) * 0.07 -
      Math.sin(swing * Math.PI) * 0.06 +
      Math.sin(land * Math.PI) * (spring ? 0.19 : heavy ? 0.12 : 0.075);
    lean = (swing * 0.24 - 0.09) * (1 - land);
  } else if (castT > 0 && windup) {
    const load = smooth(timing.progress);
    pressure = 0.07 * load;
    lean = -0.09 * load;
  } else if (attackT > 0) {
    // Contact monsters have already struck when their timer starts.
    const t = clamp(attackT / duration);
    lean = 0.21 * smooth(t);
    pressure = Math.sin(t * Math.PI * 2) * (spring ? 0.13 : 0.055);
  } else {
    pressure = hit * (heavy ? 0.04 : spring ? 0.15 : 0.085);
    lean = -0.14 * hit;
  }
  return { width: 1 + pressure * 0.62, height: 1 - pressure, rotation: lean * side * (heavy ? 0.7 : 1) };
}

type Draw = Parameters<typeof drawMonsterSprite>;
function fragments(c: CanvasRenderingContext2D, m: Monster, t: number) {
  const stone = m.fieldBoss === 'stone_guardian';
  const liquid = m.kind === 'slime';
  const light = stone ? '#ffe098' : liquid ? '#9efaff' : '#e3dbc1';
  const dark = stone ? '#a68b64' : liquid ? '#3cadda' : '#b59374';
  c.globalAlpha *= 1 - t * t;
  for (const sign of [-1, 1]) {
    for (let i = 0; i < (stone || liquid ? 4 : 2); i++) {
      const x = sign * (5 + i + t * (6 + 2 * i));
      const y = -(1 - t) * (1 + (i % 2) * 2 + t * (12 + 7 * (i % 3)));
      const size = i % 2 ? 1 : 2;
      c.fillStyle = dark;
      c.fillRect(x, y, size + 1, size + 1);
      c.fillStyle = light;
      c.fillRect(x, y, size, 1);
    }
  }
}

// Fragments follow the lifted arms, then accelerate back into the floor.
// Their height is local to the body, independent of the damaging zone.
function gather(c: CanvasRenderingContext2D, m: Monster, x: number, y: number) {
  const boss = m.fieldBoss;
  if (!boss || !(m.castT > 0 || m.attackT > contact)) return;
  const lift =
    m.castT > 0
      ? smooth(clamp(1 - m.castT / FIELD_BOSSES[boss].windup))
      : 1 - clamp((duration - m.attackT) / approach) ** 3;
  if (lift <= 0) return;
  const stone = boss === 'stone_guardian';
  c.save();
  c.globalAlpha *= Math.min(1, lift * 3);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const h = lift ** (1 + i * 0.45);
      const dx = Math.round(x + sign * (14 - (stone ? 4 : 6) * h + (i % 2) * 2));
      const dy = Math.round(y - (21 - 6 * i) * h);
      c.fillStyle = stone ? '#806856' : '#217ab5';
      c.fillRect(dx, dy, 2, 2);
      c.fillStyle = stone ? '#ffe59b' : '#aeffff';
      c.fillRect(dx, dy, 1, 1);
    }
  }
  c.restore();
}

function accent(c: CanvasRenderingContext2D, m: Monster, x: number, y: number) {
  const { kind, attackT, fieldBoss } = m;
  if (fieldBoss) gather(c, m, x, y);
  if (!(attackT > 0)) return;
  if (attackT > contact && (kind === 'bristle_boar' || kind === 'cave_bat' || kind === 'paper_crane')) {
    const dx = m.targetX - m.x,
      dy = m.targetY - m.y;
    if (Math.hypot(dx, dy) < 2) return;
    c.save();
    c.translate(x, y - (kind === 'bristle_boar' ? 8 : 14));
    c.rotate(Math.atan2(dy, dx));
    c.globalAlpha *= 0.65 * Math.sin(Math.PI * clamp((duration - attackT) / approach));
    c.fillStyle = kind === 'bristle_boar' ? '#f1b67a' : '#caedff';
    c.fillRect(-21, -4, 11, 1);
    c.fillRect(-24, 1, 14, 1);
    c.fillRect(-16, 4, 7, 1);
    c.restore();
    return;
  }
  const delayed = fieldBoss || wildKind(kind) || kind === 'forest_wolf';
  const t = delayed ? 1 - attackT / contact : (duration - attackT) / 0.15;
  if (t < 0 || t >= 1) return;
  const ground =
    fieldBoss === 'stone_guardian' ||
    fieldBoss === 'slime_king' ||
    kind === 'bristle_boar' ||
    kind === 'forest_wolf' ||
    (kind === 'slime' && !fieldBoss);
  const shot = wildKind(kind) && 'speed' in WILD[kind];
  if (shot && m.wildReaction === 'held_shot') return;
  if (!ground && !shot && (kind !== 'goblin' || fieldBoss)) return;
  c.save();
  c.translate(x, y);
  if (ground) fragments(c, m, t);
  else {
    // Brief local follow-through only. No secondary projectile or hit marker.
    c.translate(0, -10);
    c.rotate(
      m.dir === 'right' ? 0 : m.dir === 'left' ? Math.PI : m.dir === 'up' ? -Math.PI / 2 : Math.PI / 2,
    );
    c.globalAlpha *= 1 - t;
    if (shot) {
      c.fillStyle = '#ffefae';
      c.fillRect(6, -1, 6, 2);
      c.fillRect(8, -3, 2, 6);
    } else {
      c.fillStyle = '#ffe4a4';
      for (let i = 0; i < 8; i++) {
        const h = i - 6 + t * 7;
        c.fillRect(12 - h * h * 0.09, h, 1 + i / 5, 1.2);
      }
    }
  }
  c.restore();
}

// Pass null on the WebGPU overlay. Its depth sprite already owns the body.
export function paintMonsterAction(c: Draw[0], sheets: Draw[1] | null, m: Draw[2], opts: Draw[3], skin?:CreatureSkin) {
  const x = m.x - opts.camX,
    y = m.y - opts.camY - launchHeight(m);
  const id=creatureId(m);
  if (skin?.kind !== id) skin = sheets && id ? creatureSkin(sheets, id) : undefined;
  // A paper double has the same fallback sheet as the original. Opacity
  // and the display identity apply equally to the scene and the replay.
  if (m.echo) { c.save(); c.globalAlpha *= .48; }
  if (sheets && skin && skin.kind===id) {
    paintCreature(c, skin, creaturePose(skin.rig,m,opts.time), x, y, 1, false, m.flashT > 0);
  } else if (sheets) {
    const body = m.kind === 'goblin_king' ? kingAction(m)
      : m.echo ? { ...m, fieldBoss:'faceless_puppet' as const } : m;
    const pose = monsterMotion(m.kind, m.dir, body, m.fieldBoss, m.wolfKing);
    if (pose) {
      c.save();
      c.translate(x, y);
      if (pose.rotation) c.rotate(pose.rotation);
      c.scale(pose.width, pose.height);
      c.translate(-x, -y);
    }
    drawMonsterSprite(c, sheets, body, opts);
    if (pose) c.restore();
  }
  if (m.echo) c.restore();
  else if (m.kind !== 'goblin_king') accent(c, m, x, y);
  else if (skin?.kind !== id) paintHammer(c, m, x, y);
}

export function paintKnightThrust(ctx:CanvasRenderingContext2D,
  m:Readonly<Pick<Monster,'x'|'y'|'targetX'|'targetY'|'castT'|'attackT'>>,x=m.x,y=m.y){
  if(!m.castT&&!m.attackT)return;
  const {angle,length,radius:r}=knightThrust(m);
  const progress=m.castT?0:Math.min(1,(duration-m.attackT)/approach);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  if(m.attackT>contact||m.castT){
    ctx.fillStyle='rgba(143,36,51,.25)';
    ctx.fillRect(0,-r,length,r*2);
    ctx.fillStyle='#ffca86';
    ctx.fillRect(0,-r,length,1);
    ctx.fillRect(0,r-1,length,1);
    ctx.fillRect(length-1,-r,1,r*2);
    const load=1-(m.castT?m.castT+approach:m.attackT-contact)/(FIELD_BOSSES.broken_thread_knight.windup+approach);
    ctx.fillStyle='#f47250';
    for(const side of [-1,1])ctx.fillRect(0,side*r-(side>0?2:0),load*length,2);
  }
  const tip=length*progress**3;
  if(tip>5){
    // Draw a split gold thread and a narrow, tapering steel core within the lane.
    ctx.globalAlpha*=Math.min(1,m.attackT/contact);
    for(const side of [-1,1]){
      ctx.beginPath();
      ctx.moveTo(0,side*2);
      ctx.quadraticCurveTo(tip*.58,side*12,tip,0);
      ctx.lineWidth=1;
      ctx.strokeStyle='#ffb570';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.lineTo(tip*.67,side*3);
      ctx.lineTo(tip,0);
      ctx.fillStyle=side<0?'#fff7d0':'#82c0cf';
      ctx.fill();
    }
  }
  ctx.restore();
}
