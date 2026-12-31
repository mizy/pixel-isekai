import { creatureSkin, drawEntitySprite, type Assets, type CreatureSkin } from '../../assets';
import { creatureId, type Monster } from '../../data';
import { paintCreature } from '../skeletal/creature';

type Subject = Pick<Monster, 'kind' | 'x' | 'y' | 'dir' | 'elite' | 'name' | 'echo' | 'fieldBoss' | 'wolfKing'>;
type Point = Readonly<Pick<Subject, 'x' | 'y' | 'dir'>>;

// Detached pose data. Never keep an enemy, image, gameplay target or pool handle.
export function departure(foe: Readonly<Subject>, skin?: CreatureSkin, diagonal?: 'se' | 'ne') {
  const creature = creatureId(foe);
  if (!creature) return;
  const clip = foe.echo ? 'false_dissolve' : 'death';
  const track = skin?.kind === creature && skin.rig.clips.find((c) => c.id === clip && !c.loop);
  // The paper double historically also fades on its legacy sheet. A missing
  // death take retains the original hit particles without a stand-in enemy.
  if (!track && !foe.echo) return;
  const { fps, frames } = track || { fps: 28, frames: 17 };
  const { x, y, dir } = foe;
  return Object.freeze({ x, y, dir, ...(diagonal && {diagonal}), creature, clip, fps, frames, duration: frames / fps } as const);
}

export type Departure = NonNullable<ReturnType<typeof departure>>;
export type ExitFrame = Point & Readonly<Pick<Departure, 'creature' | 'clip' | 'diagonal'> & { frame: number; alpha: number }>;

// Both rendering paths seek by elapsed, unfrozen simulation seconds.
// Show the fall at full strength before fading. Paper fades from frame zero.
export function sampleDeparture(take: Departure, elapsed: number): ExitFrame | undefined {
  const { x, y, dir, creature, clip, fps, frames } = take;
  const cursor = elapsed * fps;
  if (!(cursor >= 0 && cursor + 1e-8 < frames)) return;
  const paper = clip === 'false_dissolve';
  const t = paper ? cursor / frames : Math.max(0, (cursor / frames - 0.45) / 0.55);
  const alpha = (paper ? 0.48 : 1) * (1 - t * t * (3 - 2 * t));
  return Object.freeze({ x, y, dir, ...(take.diagonal && {diagonal:take.diagonal}), creature, clip, frame: Math.min(frames - 1, cursor), alpha });
}

export function paintDeparture(
  ctx: CanvasRenderingContext2D,
  sprites: Readonly<Partial<Assets['sprites']>>,
  pose: ExitFrame,
  camX = 0,
  camY = 0,
  preview?: CreatureSkin,
) {
  const { clip, dir, alpha } = pose;
  const x = pose.x - camX,
    y = pose.y - camY;
  const skin = preview?.kind === pose.creature ? preview : creatureSkin(sprites, pose.creature);
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    if (skin?.rig.clips.some((c) => c.id === clip && !c.loop)) paintCreature(ctx, skin, pose, x, y);
    else if (clip === 'false_dissolve') {
      const image = sprites.faceless_puppet ?? sprites.goblin;
      if (image)
        drawEntitySprite(
          ctx,
          image,
          { x, y, dir, moving: false, animT: 0, attackT: 0, castT: 0, hurtT: 0, flashT: 0, phase: 0 },
          { time: 0, camX: 0, camY: 0, shadow: false },
        );
    }
  } finally {
    ctx.restore();
  }
}
