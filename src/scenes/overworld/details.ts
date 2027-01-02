import {assembleStory} from '../../animation';
import {appendMotion} from './chapterActors';
import { paintProtection } from './protection';
import { paintPages, paintRelics } from './pagePainting';
import { paintRain, street } from './town';
import { FOREST_TRAVELER_ID, forestTravelerPresentation, moonlit, townWeather } from '../../data';
import { drawPickup } from '../../assets';
import { bossChargePreview } from '../../combat';
import { ST,PLACES, POIS, PROJECTILE_TRAIL, STRONGHOLDS, TILE, strongholdAnchorPos } from '../../data';
import { groundCue, paintAirStone, paintBody, paintStone, paintStoneGrit, paintProjectiles } from '../../effects';
import type { WorldSprite, SceneTextureRef } from '../../graphics';
import { drawPoiSprite, paintMotion , wildernessCampPoiArt } from '../../world';
import { drawWarning } from '../dungeon/level';
import type { Presentation } from './presentation';
import type { SceneSnapshot, SnapshotProjectile } from './snapshot';
import type { LightQuery } from './lights';

const sketchFlags = Object.freeze(['bridge','stone','tree','lamp','learn_bridge','learn_stone','learn_tree']);
const relicFlags = Object.freeze(['pet','tail','blade','brush','ring','staff','cloak']);
const caveFlags = Object.freeze(['vine','cave']);
function pageKey(drawn: (id: string) => boolean, flags: readonly string[]) {
  let key = 0;
  for (const flag of flags) key = key * 2 + Number(drawn(flag));
  return String(key);
}

type Paint = (ctx: CanvasRenderingContext2D, left: number, top: number) => void;

// A bake is an immutable, local texture. Only the GPU places it in the world.
// Never repaint a canvas referenced by a previously submitted frame.
function bake(width: number, height: number, paint: Paint, left = 0, top = 0): SceneTextureRef {
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const ctx = source.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paint(ctx, left, top);
  return Object.freeze({ source });
}

// The trail is baked facing right, then rotated with the projectile. Clip at
// the first blocked segment in world space before caching the local texture.
function trailLength(shot: SnapshotProjectile, blocked: LightQuery['lightBlocked']) {
  const { segments, spacing } = PROJECTILE_TRAIL;
  const length = segments * spacing;
  if (!blocked || shot.type !== 'fireball') return length;
  const dx = Math.cos(shot.rotation), dy = Math.sin(shot.rotation);
  for (let d = spacing; d <= length; d += spacing) {
    if (blocked(shot.x - dx * d, shot.y - dy * d)) return d - spacing;
  }
  return length;
}

export function createWorldDetails(view: Pick<Presentation,
  'assets' | 'day' | 'world' | 'lowDetail' | 'dungeon' | 'player' | 'flags' | 'poiFound' | 'interactables' |
  'monsters' | 'pickups' | 'arcFx' | 'reviveFxT' | 'suppressImpacts' | 'hours' | 'nightFactor' |
  'renderSlash' | 'renderRespawnFx' | 'renderReviveFx' | 'renderStrongholdAnchors' | 'renderFinaleOmen'
> & Partial<Pick<Presentation, 'drawn'|'prologue'|'quest'>>) {
  const pages = new Map<string, { key: string; texture: SceneTextureRef }>();
  const motion = new Map<string, WorldSprite>();
  const glyphs = new Map<number, SceneTextureRef>();
  let visibleWind: readonly WorldSprite[] | undefined;
  let area = '';
  const icons = new Map<string, SceneTextureRef>();
  const trails = new Map<string, SceneTextureRef>();
  let phase = '';
  let previousTime = -1;
  let previousArea = '';
  const propTextures=new Map<string,SceneTextureRef>();
  let grit:SceneTextureRef|undefined, shadow:SceneTextureRef|undefined;

  function frame(snapshot: SceneSnapshot, generation: number, lit: boolean, blocked?: LightQuery['lightBlocked']): readonly WorldSprite[] {
    const { camera, viewport, time, sceneId } = snapshot;
    const sprites: WorldSprite[] = [];
    const right = camera.x + viewport.width, bottom = camera.y + viewport.height;
    const visible = (x: number, y: number, r: number) =>
      x >= camera.x - r && x <= right + r && y >= camera.y - r && y <= bottom + r;
    function local(id: string, x: number, y: number, size: number, sortY: number, paint: Paint) {
      if (!visible(x, y, size / 2)) return;
      const texture = bake(size, size, paint, x - size / 2, y - size / 2);
      sprites.push({ id, texture, x, y, sortY, width: size, height: size, anchorY: 0.5 });
    }

    const key = generation + ':' + sceneId + ':' + view.lowDetail + ':' + Math.floor(time * (view.lowDetail ? 3 : 8));
    if (key !== phase) {
      motion.clear();
      visibleWind = undefined;
      phase = key;
    }
    if (sceneId !== previousArea || Math.floor(previousTime * 16) !== Math.floor(time * 16)) {
      trails.clear();
      previousArea = sceneId;
      previousTime = time;
    }
    const p = view.player;
    const cover = (id: string, texture: SceneTextureRef, alpha: number) =>
      sprites.push({ id, x: camera.x, y: camera.y, width: viewport.width, height: viewport.height,
        texture, alpha, anchorX: 0, anchorY: 0, sortY: 10000 });
    if (sceneId === 'world') {
      if (view.drawn) {
        const { drawn, hours, day, assets } = view;
        // Small world-space textures. Never bake the whole viewport or the player into a tile.
        const tile = (id: string, x: number, y: number, width: number, key: string, paint: Paint, sortY = -1, height = width) => {
          if (!visible(x, y, Math.max(width, height) / 2)) return;
          const old = pages.get(id);
          if (old?.key !== key) {
            pages.set(id, { key, texture: bake(width, height, paint, x - width / 2, y - height / 2) });
          }
          sprites.push({ id, x, y, sortY, width, height, anchorY: 0.5, texture: pages.get(id)!.texture });
        };
        const page: Paint = (ctx, left, top) => paintPages(ctx, left, top, drawn, day, hours, assets, time);
        const showSketches=!view.quest||view.quest.stage>=ST.DUNGEON_DOOR||drawn('learn_bridge');
        if(!view.prologue?.arrival&&showSketches)tile('sketches',2548,2528,144,pageKey(drawn,sketchFlags),page);
        tile('vine', 4200, 2652, 104, pageKey(drawn, caveFlags), page);
        if (moonlit(day, hours)) tile('moon', 3080, 996, 224, 'moon', page);
        tile('home', 2648, 2240, 80, String(drawn('pet')) + Math.floor(hours * 4), page);
        if (hours >= 22 || hours < 4) tile('vendor', 4424, 3192, 64, phase, page, 3208);
        if (drawn('rescued')) tile('traveler', 2680, 2888, 64, phase, page, 2904);
        const { rain, open } = townWeather(hours);
        // Include both walkers and the rain shelter at x + 60. Preserve
        // world-space coordinates and foot sorting while trimming blank rows.
        tile('street', 2568, 2632, 144, phase + rain + open,
          (ctx, x, y) => street(ctx, x, y, hours, time, 144, 64, assets), 2654, 64);
        if (rain) {
          const size = 128;
          const rainKey = 'rain:' + phase;
          let texture = trails.get(rainKey);
          if (!texture) {
            texture = bake(size, size, ctx => paintRain(ctx, time, size, size));
            trails.set(rainKey, texture);
          }
          for (let dy = 0; dy < viewport.height; dy += size)
            for (let dx = 0; dx < viewport.width; dx += size)
              sprites.push({ id: 'rain:' + dx + ':' + dy, texture, x: camera.x + dx, y: camera.y + dy,
                anchorX: 0, anchorY: 0, width: size, height: size, sortY: 9999 });
        }
        const gear = pageKey(drawn, relicFlags);
        if (gear !== '0') tile('relics', p.x, p.y - 14, 164, phase + gear + (hours >= 18 || hours < 7),
          ctx => paintRelics(ctx, 82, 96, drawn, hours, time), p.y + 1);
      }
      const shade = lit ? 0 : view.nightFactor();
      if (shade > 0) {
        let night = icons.get('night');
        if (!night) {
          night = bake(1, 1, ctx => { ctx.fillStyle = '#0c1341'; ctx.fillRect(0, 0, 1, 1); });
          icons.set('night', night);
        }
        cover('night', night, shade * 0.42);
      }
      for (const [id, alpha] of [
        ['dawn', 1 - Math.abs(view.hours - 6.5) / 2.5],
        ['dusk', 1 - Math.abs(view.hours - 18.5) / 3],
      ] as const) {
        if (alpha <= 0) continue;
        let tint = icons.get(id);
        if (!tint) {
          tint = bake(48, 27, ctx => {
            const gradient = ctx.createLinearGradient(0, 0, 48, 27);
            gradient.addColorStop(0, id === 'dawn' ? '#ffc67030' : '#ffc6700f');
            gradient.addColorStop(1, id === 'dawn' ? '#ff70490f' : '#ff704938');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 48, 27);
          });
          icons.set(id, tint);
        }
        cover(id, tint, alpha);
      }
    }
    if (sceneId !== 'dungeon') {
      if (view.world.visitMotion) {
        const x = Math.floor(camera.x / 64) * 64, y = Math.floor(camera.y / 64) * 64;
        const bounds = x + ',' + y + ',' + viewport.width + ',' + viewport.height;
        if (!visibleWind || area !== bounds) {
          const patches: WorldSprite[] = [];
          view.world.visitMotion((dx, dy, index) => {
            let texture = glyphs.get(index);
            if (!texture) {
              texture = bake(8, 8, ctx => paintMotion(ctx, 0, 0, index));
              glyphs.set(index, texture);
            }
            patches.push(Object.freeze({ id: 'wind:' + patches.length, texture,
              x: x + dx, y: y + dy, width: 8, height: 8, anchorX: 0, anchorY: 0, sortY: -1 }));
          }, x, y, time, view.lowDetail, viewport.width + 64, viewport.height + 64);
          visibleWind = patches;
          area = bounds;
        }
        for (const patch of visibleWind) {
          // Retain one extra tile at the edge for subpixel camera motion.
          if (!visible(patch.x + 4, patch.y + 4, TILE + 4)) continue;
          sprites.push(patch);
        }
      } else {
        const size = 256;
        for (let y = Math.floor(camera.y / size) * size; y < bottom; y += size) {
          for (let x = Math.floor(camera.x / size) * size; x < right; x += size) {
            const id = 'wind:' + x + ':' + y;
            let patch = motion.get(id);
            if (!patch) {
              const texture = bake(size, size, ctx => {
                view.world.drawMotion(ctx, x, y, time, view.lowDetail, size, size);
              });
              patch = Object.freeze({ id, x, y, sortY: -1, width: size, height: size, texture, anchorX: 0, anchorY: 0 });
              if (motion.size >= 12) motion.delete(motion.keys().next().value!);
              motion.set(id, patch);
            }
            sprites.push(patch);
          }
        }
      }
    }
    if (sceneId === 'world') {
      for (const def of POIS) {
        const x = (def.tx + 0.5) * TILE, y = (def.tz + 0.5) * TILE;
        if (!visible(x, y, 48)) continue;
        const discovery = view.poiFound[def.id];
        const opened = !!discovery?.opened;
        const kind = def.id === FOREST_TRAVELER_ID
          ? forestTravelerPresentation(discovery?.travelerOutcome).kind : def.kind;
        const id = 'poi:' + def.id;
        if(def.id===FOREST_TRAVELER_ID&&kind==='traveler'){
          const take=view.assets.actors?.chapter?.motion(def.id,'down',opened?'rest_sit':'map_read',time);
          if(appendMotion(assembleStory(view.assets.actors??undefined,take),id,x,y+8,sprites,.43))continue;
        }
        const key = id + ':' + kind + ':' + opened;
        let texture = trails.get(key);
        if (!texture) {
          texture = bake(80, 80, ctx => drawPoiSprite(ctx, kind, 40, 48, opened, time,wildernessCampPoiArt(view.assets?.env??null,def.id)));
          trails.set(key, texture);
        }
        sprites.push({ id, x, y, sortY: y, width: 80, height: 80, texture, anchorY: 0.5 });
      }
      for (const def of STRONGHOLDS) {
        const { x, y } = strongholdAnchorPos(def);
        local('anchor:' + def.id, x, y, 192, y, view.renderStrongholdAnchors);
      }
      for (const it of view.interactables) {
        if (it.kind !== 'herb' || !it.herbActive || !visible(it.x, it.y, 16)) continue;
        let texture = icons.get('herb-marker');
        if (!texture) {
          texture = bake(12, 12, ctx => {
            ctx.fillStyle = '#b4ffdc';
            ctx.fillRect(5, 2, 2, 2);
            ctx.fillRect(2, 6, 2, 2);
            ctx.fillStyle = '#7fe7ff';
            ctx.fillRect(9, 5, 2, 2);
          });
          icons.set('herb-marker', texture);
        }
        sprites.push({ id: 'herb:' + it.x + ':' + it.y, texture, x: it.x, y: it.y, width: 12, height: 12,
          alpha: 0.6 + 0.4 * Math.sin(time * 3 + it.x) });
      }
      for (const m of view.monsters) {
        if (!m.dead || !(m.respawnT > 0 && m.respawnT <= 1.15)) continue;
        local('respawn:' + m.homeX + ':' + m.homeY, m.homeX, m.homeY - 14, 40, m.homeY, view.renderRespawnFx);
      }
      if (view.flags.firstPageFinalized) {
        const x = PLACES.fountain.tx * TILE + 8, y = PLACES.fountain.tz * TILE + 8;
        local('omen', x, y - 12, 128, y, view.renderFinaleOmen);
      }
      if (view.reviveFxT > 0) local('revive', p.x, p.y - 22, 56, p.y + 1, view.renderReviveFx);
    }
    if (sceneId === 'dungeon') {
      let shade = icons.get('dungeon');
      if (!shade) {
        shade = bake(128, 128, ctx => {
          const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 14);
          g.addColorStop(0, 'rgba(4,6,18,0.05)');
          g.addColorStop(1, 'rgba(4,6,18,0.38)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 128, 128);
        });
        icons.set('dungeon', shade);
      }
      sprites.push({ id: 'shade', x: p.x, y: p.y - 12, anchorY: 0.5, sortY: 9999,
        width: 1024, height: 1024, texture: shade });
      for (const lamp of view.dungeon?.data.lamps ?? []) {
        if (!visible(lamp.x, lamp.y, lamp.r)) continue;
        const key = 'glow:' + lamp.color.join(',');
        let glow = icons.get(key);
        if (!glow) {
          glow = bake(64, 64, ctx => {
            const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
            g.addColorStop(0, 'rgb(' + lamp.color.join(',') + ')');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 64, 64);
          });
          icons.set(key, glow);
        }
        sprites.push({ id: 'lamp:' + lamp.x + ':' + lamp.y, x: lamp.x, y: lamp.y, texture: glow,
          width: lamp.r * 2, height: lamp.r * 2, sortY: 10000, anchorY: 0.5, additive: true,
          alpha: 0.34 * lamp.intensity * (0.86 + 0.14 * Math.sin(time * 9 + lamp.x * 0.13)) });
      }
    }
    const boss = sceneId === 'dungeon' ? view.dungeon?.boss : null;
    if (boss && !boss.dead && (boss.bossTelegraph ?? 0) > 0) {
      const data = view.dungeon?.data;
      const chargePreview = boss.bossMove === 'charge' && data
        ? bossChargePreview(boss, data.width, data.height) : undefined;
      const extent = chargePreview ? Math.max(60, chargePreview.extent + 2)
        : Math.ceil(Math.max(60, Math.hypot(boss.bossChargeX ?? 0, boss.bossChargeY ?? 0) * 0.42 + 12));
      local('warning', boss.x, boss.y, extent * 2, -0.5, (ctx, camX, camY) =>
        drawWarning(ctx, { boss, player: { x: p.x, y: p.y, barrierT: 0 }, time, camX, camY, chargePreview }));
    }
    if (p.barrierT > 0 || p.starlightT > 0 && p.starlightCharges > 0) {
      local('shield', p.x, p.y - 20, 64, p.y + 1, (ctx, camX, camY) => {
        paintProtection(ctx,p,time,camX,camY);
      });
    }
    let i = 0;
    for (const pk of view.pickups) {
      if (!visible(pk.x, pk.y, 16) || pk.life < 5 && Math.floor(pk.life * 6) % 2 === 0) continue;
      let texture = icons.get(pk.kind);
      if (!texture) {
        texture = bake(24, 24, ctx => drawPickup(ctx, pk.kind, 12, 12));
        icons.set(pk.kind, texture);
      }
      sprites.push({ id: 'drop:' + i++, texture, x: pk.x, y: pk.y + Math.round(Math.sin(pk.bob) * 2),
        width: 24, height: 24, anchorY: 0.5, sortY: pk.y });
    }
    if (!view.suppressImpacts) for (const arc of view.arcFx) {
      // Falling shafts and tails extend well above the ground footprint.
      const size = 2 * Math.ceil(arc.radius + (arc.kind==='frostWave'?34:24));
      if(arc.kind==='volley'){
        local('arc:' + i++,arc.x,arc.y-92,Math.max(272,size),arc.y+16,
          (ctx,left,top)=>view.renderSlash(ctx,left,top,arc));
        continue;
      }
      local('arc:' + i++, arc.x, arc.y, size, groundCue(arc.kind)?arc.y-arc.radius-1:arc.y+16,
        (ctx, left, top) => view.renderSlash(ctx, left, top, arc));
    }
    for(const s of snapshot.props ?? []) {
      if(!visible(s.x,s.y,28))continue;
      const phase=(s.burning || s.charged) && !view.lowDetail ? Math.floor(time*8)%4 : 0;
      const key=[s.appearance,s.wet,s.frozen,s.charged,s.burning,phase].join(':');
      const size=s.appearance==='stone'?10:40;
      let image=propTextures.get(key);
      if(!image) {
        image=bake(size,size,ctx=>paintBody(ctx,s,size/2,size/2,phase));
        propTextures.set(key,image);
      }
      shadow ??= bake(10,10,ctx=>paintStone(ctx,5,5,true));
      sprites.push({id:'stone-shadow:'+s.id,x:s.x,y:s.y,sortY:s.y-1,width:10,height:10,texture:shadow,anchorY:.5,
        ...(s.appearance==='stone'&&s.trailAngle!==undefined && {alpha:Math.max(.32,1-s.z/36)})});
      if(s.appearance==='stone'&&s.trailAngle!==undefined){
        const phase=Math.floor(time*24)%12;
        const cache='flying:'+phase+':'+view.lowDetail;
        let texture=propTextures.get(cache);
        if(!texture){
          texture=bake(64,32,ctx=>paintAirStone(ctx,32,16,phase/24,view.lowDetail));
          propTextures.set(cache,texture);
        }
        sprites.push({id:'prop:'+s.id,x:s.x,y:s.y-s.z,sortY:s.y+1,width:64,height:32,
          texture,anchorY:.5,rotation:s.trailAngle});
        continue;
      }
      if(s.trailAngle!==undefined) {
        grit ??= bake(28,8,ctx=>paintStoneGrit(ctx,14,4));
        sprites.push({id:'grit:'+s.id,x:s.x,y:s.y-s.z,sortY:s.y+1,width:28,height:8,
          texture:grit,anchorY:.5,rotation:s.trailAngle});
      }
      sprites.push({id:'prop:'+s.id,x:s.x,y:s.y-s.z,sortY:s.y+1,width:size,height:size,texture:image,anchorY:.5});
    }
    for (const shot of snapshot.projectiles) {
      if (!visible(shot.x, shot.y, 48)) continue;
      const orb = shot.type === 'orb' || shot.type === 'shard';
      const kind = shot.type === 'arrow' ? 'arrow' : shot.type === 'shard' ? 'shard' : orb ? 'orb' : 'fireball';
      const length = trailLength(shot, blocked);
      const key = kind + ':' + shot.enemy + ':' + shot.element + ':' + length;
      let texture = trails.get(key);
      if (!texture) {
        texture = bake(96, 96, ctx => {
          paintProjectiles(ctx, [{
            x: 48, y: 48, vx: 1, vy: 0, kind, element: shot.element, owner: orb || shot.enemy ? 'enemy' : 'player',
          }], time, 0, 0, true, true);
          if (!orb && length < PROJECTILE_TRAIL.segments * PROJECTILE_TRAIL.spacing)
            ctx.clearRect(0, 0, 48 - length, 96);
        });
        trails.set(key, texture);
      }
      sprites.push({ id: 'tail:' + shot.id, texture, x: shot.x, y: shot.y,
        width: 96, height: 96, anchorY: 0.5, sortY: shot.y - 0.1, rotation: shot.rotation });
    }
    return sprites;
  }
  return frame;
}
