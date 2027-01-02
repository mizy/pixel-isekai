import { PROJECTILE_TRAIL, SPELL_EFFECTS, TILE } from '../../data';
import type { NightLampView } from '../../effects';
import type { SceneLighting, WorldLight } from '../../graphics';
import type { SceneSnapshot } from './snapshot';

export interface LightQuery {
  readonly lowDetail?: boolean;
  readonly chargeLight?: WorldLight;
  readonly skillLights?: readonly WorldLight[];
  readonly flags?: { readonly firstPageFinalized?: boolean };
  nightFactor?(): number;
  readonly lightBlocked?: (x: number, y: number) => boolean;
}

export function worldLighting(
  snapshot: SceneSnapshot, query: LightQuery, lamps: readonly NightLampView[] = [],
): SceneLighting | undefined {
  if (query.lowDetail !== false) return;
  const outdoor = snapshot.sceneId === 'world';
  const night = outdoor ? query.nightFactor?.() ?? 0 : 0;
  const lights: WorldLight[] = [];
  const blocked = query.lightBlocked;
  const { camera, viewport } = snapshot;
  function add(light: WorldLight) {
    const { x, y, radius } = light;
    if (!blocked) { lights.push(light); return; }
    if (x + radius < camera.x || y + radius < camera.y ||
        x - radius > camera.x + viewport.width || y - radius > camera.y + viewport.height) return;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const mask = [0, 0, 0, 0];
    const reach = Math.min(4, Math.ceil(radius / TILE));
    let occluded = false;
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if ((!dx && !dy) || !blocked((tx + dx + 0.5) * TILE, (ty + dy + 0.5) * TILE)) continue;
        const bit = (dy + 4) * 9 + dx + 4;
        mask[Math.floor(bit / 21)] |= 1 << (bit % 21);
        occluded = true;
      }
    }
    const grid = Object.freeze([4 + x / TILE - tx, 4 + y / TILE - ty, radius / TILE, 0]);
    lights.push(occluded ? { ...light, occlusion: { grid, mask: Object.freeze(mask) } } : light);
  }
  const charge = query.chargeLight;
  if (charge) add(charge);
  for(const light of query.skillLights??[])add(light);
  for(const body of snapshot.props??[]){
    if(body.appearance==='stone'&&body.trailAngle!==undefined)
      add({x:body.x,y:body.y-body.z,radius:17,color:0xffac47,strength:.35,emission:true});
  }
  for (const shot of snapshot.projectiles) {
    if (shot.type !== 'fireball') continue;
    const flight = SPELL_EFFECTS[shot.element ?? 'fire'].flight;
    const tint = shot.enemy ? PROJECTILE_TRAIL.enemyGlow : flight.glow;
    add({
      x: shot.x, y: shot.y, radius: flight.radius,
      color: Number.parseInt(tint.slice(1), 16),
      strength: flight.strength, emission: true,
    });
  }
  const omen = query.flags?.firstPageFinalized ? 0.12 : 0;
  for (const lamp of outdoor ? lamps : []) {
    const brightness = lamp.kind === 'magic' || lamp.kind === 'torch'
      ? Math.max(night, 0.42 + omen) : night + omen;
    const pulse = 0.92 + 0.08 * Math.sin(snapshot.time * 3 + lamp.x * 0.05);
    const strength = brightness * lamp.intensity * pulse;
    if (strength <= 0.03) continue;
    const [r, g, b] = lamp.color;
    add({
      x: lamp.x, y: lamp.y - (lamp.lightHeight ?? (lamp.kind === 'lamp' ? 22 : 0)),
      radius: lamp.r, color: (r << 16) | (g << 8) | b, strength: strength * 0.45,
      emission: false,
    });
  }
  return lights.length ? { night, lights } : undefined;
}
