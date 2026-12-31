import { H as BASE_H, W as BASE_W, PLACES, TILE } from '../../data';
import { indexScenery, occluded } from '../spatial/visibility/scenery';
import { drawEnvSprite, envPropVariant } from './artwork';
import { drawLampPole, drawPortalBase } from './discoveries';
import { drawStall } from './monuments';
import { drawProp } from './props';
import { herbGardenFenceJob } from './herb-garden-fence-art';
import { walkableCartOverlapsActor } from './town-threshold-art';
import { DepthLayer, T, World, drawShadow, hash2, tileToWorld } from './tiles';
import type { townScenery } from './townScenery';
import { addLakeShoreScenery, addLakeVillageWorkScenery } from './lake-shore-art';
import { lakeLandingDetails } from './lake-life-art';
import { lakeNorthTiePeg,creekRailEndJobs } from './shore-fixtures-art';
import { addForestTrailScenery } from './forest-trail-art';
import { forestLifeDetails } from './forest-life-art';
import { banditLifeDetails } from './bandit-life-art';
import { ruinLifeDetails } from './ruin-life-art';
import { addFarmsteadScenery } from './farmstead-art';
import { northRoadLifeJobs } from './farm-road-life';
import { explorationClueJobs } from './exploration-clue-art';
import { addRiverRestScenery } from './river-rest-art';
import { riverLifeDetails,riverReturnFlowJob } from './river-life-art';
import { southWaystationWorkJobs } from './south-waystation-art';
import { townLifeDistrictId,townLifeJob,townLifeStallId } from './town-life-art';

export function districts(context: ReturnType<typeof townScenery>) {
  const { decor, lamps, stalls, props, getG, env, envHd, jobs, market } = context;

  const districts: number[][] = [
    // 北墙树篱与住宅支路
    [6, 146, 137, 26],
    [13, 150, 137, 30],
    [12, 147, 135, 21],
    [4, 141, 137, 24],
    [14, 151, 140, 49],
    [7, 154, 140, 27],
    [12, 152, 136, 21],
    [4, 167, 144, 30],
    [8, 139, 132, 72],
    [9, 145, 133, 57],
    [8, 150, 132, 65],
    [8, 153.8, 133, 47],
    [4, 157, 133, 28],
    [8, 169.7, 133, 55],
    [9, 180, 132, 66],
    [8, 146, 142, 65],
    [8, 140, 144, 58],
    [9, 156, 140, 62],
    [15, 161, 140, 32],
    [4, 162, 139.7, 31],
    [4, 177, 140.4, 29],
    [8, 169.9, 143, 63],
    [8, 167, 149, 59],
    [5, 161, 146, 37],
    [8, 140, 160, 48],
    [9, 138, 166, 64],
    // 公会与西庭
    [4, 150, 153, 30],
    [15, 156.3, 155.7, 27],
    [9, 147.5, 159, 60],
    [9, 151.3, 164, 58],
    [4, 153.5, 166, 26],
    [5, 155.7, 166.5, 34],
    [12, 156, 165, 17],
    [4, 152, 156, 27],
    [4, 156.6, 163, 22],
    [4, 161.45, 158.3, 24],
    [8, 138.3, 157, 62],
    [4, 143, 154.5, 29],
    [5, 146, 156, 36],
    [9, 137, 151, 65],
    [5, 140, 154, 31],
    // 东市与工坊
    [6, 165.2, 158.4, 22],
    [7, 162.4, 164.5, 23],
    [8, 169.4, 154, 52],
    [15, 169, 164, 34],
    [14, 175, 166, 47],
    [6, 173, 166, 24],
    [8, 180, 167, 67],
    [7, 177, 152, 27],
    [7, 172, 152, 30],
    [14, 181, 158, 45],
    [7, 178, 180, 33],
    [5, 173.5, 181, 39],
    [6, 169, 179.5, 30],
    [4, 151, 178, 32],
    [5, 178, 181, 36],
    // 水渠与民居
    [4, 157.3, 166.5, 24],
    [9, 156.7, 171.5, 43],
    [8, 164.6, 171.8, 52],
    [13, 156.8, 172.4, 31],
    [5, 162.6, 172.4, 34],
    [12, 161.6, 172.5, 17],
    [9, 164, 179.2, 53],
    [8, 156.7, 186, 50],
    [14, 151.4, 184, 39],
    [4, 157, 179.4, 26],
    [5, 148, 185, 33],
    [0, 141, 187, 48],
    [6, 145, 191, 22],
    [9, 141, 192, 66],
  ];
  if (decor) {
    for (const [cell, tx, tz, size] of districts) {
      const originalAnchor=townLifeJob(env,townLifeDistrictId(cell,tx,tz),tileToWorld(tx),tileToWorld(tz));
      if(originalAnchor){jobs.push(originalAnchor);continue;}
      const tree = cell === 8 || cell === 9;
      market(cell, tileToWorld(tx), tileToWorld(tz), tree ? size * 1.26 : size, tree ? size * 1.54 : size, cell===14&&tx===175&&tz===166);
    }
    for (let i = 0; i < 68; i++) {
      const tx = 160 + (i % 2 ? 1 : -1) * (2.1 + hash2(i, 45) * 6);
      const tz = 147 + hash2(i, 77) * 37;
      if (getG(Math.floor(tx), Math.floor(tz)) <= T.GRASS_FLOWER)
        market(12, tileToWorld(tx), tileToWorld(tz), 10 + hash2(i, 9) * 13);
    }
  }
  if (decor) {
    // 南街沿河彩旗。
    const x = tileToWorld(160),
      y = tileToWorld(170);
    jobs.push({
      x0: x - 65,
      x1: x + 65,
      y0: y - 18,
      y1: y + 3,
      y,
      radius: 0,
      motion:'town',
      draw(c,t) {
        c.strokeStyle = '#492735';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x - 65, y - 18);
        c.quadraticCurveTo(x, y + 9, x + 65, y - 18);
        c.stroke();
        for (let i = -5; i <= 5; i++) {
          const u = x + i * 11,
            v = y - 4.5 - 13.5 * ((i * 11) / 65) ** 2;
          // Upper seam stays attached; the free cloth tips swing with a
          // travelling breeze. Bounded to the original string/cell silhouette.
          const swing=Math.sin(t*Math.PI/2+i*.5)*2.6;
          c.fillStyle = ['#bc344f', '#195a89', '#eea634', '#188c87'][Math.abs(i) % 4];
          c.beginPath();
          c.moveTo(u - 4, v);
          c.lineTo(u + 4, v);
          c.lineTo(u+swing, v + 9);
          c.fill();
          c.fillStyle = '#ffdc8a';
          c.fillRect(u - 1+swing*.22, v + 2, 2, 2);
        }
      },
    });
  }
  stalls.forEach((s, si) => {
    const originalAnchor=townLifeJob(env,townLifeStallId(si),(s.tx+1.5)*TILE,(s.tz+2)*TILE);
    if(originalAnchor){jobs.push(originalAnchor);return;}
    if (decor) {
      market([0, 1, 6, 14][si], (s.tx + 1.5) * TILE, (s.tz + 2) * TILE, si < 2 ? 59 : 51);
      return;
    }
    const sp = env?.stalls?.[si];
    const spr = sp?.img;
    const x = s.tx * TILE,
      y = s.tz * TILE;
    const sw = spr && spr.naturalWidth ? spr.naturalWidth / envHd : 48;
    const sh = spr && spr.naturalHeight ? spr.naturalHeight / envHd : 40;
    jobs.push({
      x0: x + (sp?.ox ?? 0),
      x1: x + (sp?.ox ?? 0) + sw,
      y0: y + (sp?.oy ?? 0),
      y1: y + (sp?.oy ?? 0) + sh,
      y: (s.tz + 2) * TILE,
      radius: 19,
      draw: (c) => drawStall(c, s, sp),
    });
  });
  for (const p of props) {
    const gardenFence = herbGardenFenceJob(p, env);
    if (gardenFence !== undefined) {
      if (gardenFence) jobs.push(gardenFence);
      continue;
    }
    if (decor && p.kind === 'sign') {
      market(15, p.x, p.y, 32);
      continue;
    }
    if (decor && p.kind === 'board') {
      market(2, p.x, p.y + 5, 32);
      continue;
    }
    if (decor && p.kind === 'fountain') {
      market(10, p.x, p.y + 13, 43,43,false,true);
      continue;
    }
    const aiList = env?.props?.[p.kind];
    const spr = aiList?.length ? aiList[Math.abs(envPropVariant(p)) % aiList.length] : null;
    const sw = spr?.img?.naturalWidth ? spr.img.naturalWidth / envHd : 72;
    const sh = spr?.img?.naturalHeight ? spr.img.naturalHeight / envHd : 72;
    jobs.push({
      x0: p.x + (spr?.ox ?? -36) - 8,
      x1: p.x + (spr?.ox ?? -36) + sw + 8,
      y0: p.y + (spr?.oy ?? -58) - 12,
      y1: p.y + (spr?.oy ?? -58) + sh + 12,
      y: p.y,
      radius: p.kind === 'tree' ? 13 : 7,
      draw: (c) => drawProp(c, p, env),
    });
  }
  // 灯杆（静态部分，光晕由动态渲染叠加）
  for (const l of lamps) {
    if (l.kind !== 'lamp') continue;
    if (decor && Math.abs(l.x - tileToWorld(160)) < 480 && Math.abs(l.y - tileToWorld(160)) < 510) {
      l.lightHeight = 33;
      market(11, l.x, l.y + 4, 36, 53);
      continue;
    }
    const s = env?.lamp;
    const sw = s?.img?.naturalWidth ? s.img.naturalWidth / envHd : 20;
    const sh = s?.img?.naturalHeight ? s.img.naturalHeight / envHd : 34;
    jobs.push({
      x0: l.x + (s?.ox ?? -10) - 8,
      x1: l.x + (s?.ox ?? -10) + sw + 8,
      y0: l.y + (s?.oy ?? -30) - 8,
      y1: l.y + (s?.oy ?? -30) + sh + 8,
      y: l.y + 8,
      draw: (c) => {
        if (s) drawEnvSprite(c, s, l.x, l.y, envHd);
        else drawLampPole(c, l.x, l.y);
      },
    });
  }
  // 传送门光柱（静态底座）
  {
    const px = tileToWorld(PLACES.portal.tx);
    const py = tileToWorld(PLACES.portal.tz);
    const s = env?.portal;
    const sw = s?.img?.naturalWidth ? s.img.naturalWidth / envHd : 64;
    const sh = s?.img?.naturalHeight ? s.img.naturalHeight / envHd : 44;
    jobs.push({
      x0: px + (s?.ox ?? -32),
      x1: px + (s?.ox ?? -32) + sw,
      y0: py + (s?.oy ?? -22),
      y1: py + (s?.oy ?? -22) + sh,
      y: py,
      draw: (c) => {
        if (s) drawEnvSprite(c, s, px, py, envHd);
        else drawPortalBase(c, px, py);
      },
    });
  }
  addLakeShoreScenery(jobs,env);
  addLakeVillageWorkScenery(jobs,context.buildings,env);
  jobs.push(...lakeLandingDetails(env,context));
  const lakePeg=lakeNorthTiePeg(context,context.buildings);if(lakePeg)jobs.push(lakePeg);
  addForestTrailScenery(jobs,env);
  jobs.push(...forestLifeDetails(env,context,context.buildings));
  jobs.push(...banditLifeDetails(env,context));
  jobs.push(...ruinLifeDetails(env,context));
  addFarmsteadScenery(jobs,context.buildings,env);
  jobs.push(...northRoadLifeJobs(env,context,lamps));
  jobs.push(...explorationClueJobs(env,context));
  addRiverRestScenery(jobs,context.buildings,env);
  jobs.push(...riverLifeDetails(env,context,context.buildings));
  jobs.push(...creekRailEndJobs(context));
  const riverFlow=riverReturnFlowJob(context);if(riverFlow)jobs.push(riverFlow);
  jobs.push(...southWaystationWorkJobs(context.buildings));
  const visibleJobs = indexScenery(jobs);
  const ids = new Map(jobs.map((job, i) => [job, 'scenery:' + i]));
  const cache = new Map<string, HTMLCanvasElement>();
  const visibleDecorations: World['visibleDecorations'] = (cx, cy, W, H, actors, time = 0, low = false) =>
    Array.from(visibleJobs(cx, cy, W, H), (job) => {
      const x = Math.floor(job.x0) - 8,
        y = Math.floor(job.y0) - 8;
      const width = Math.ceil(job.x1) - x + 8,
        height = Math.ceil(job.y1) - y + 8;
      // 8 s for a full wheel rotation and 13 splash cycles, 4 s for cloth.
      const period = job.motion === 'wheel' ? 8 : 4;
      const tick = job.motion && Number.isFinite(time)
        ? Math.floor((Math.max(0, time) % period) * (low ? 4 : 8)) * (low ? 2 : 1) : 0;
      const id = ids.get(job)!;
      const key = job.motion ? id + '/' + tick : id;
      let source = cache.get(key);
      if (!source) {
        source = document.createElement('canvas');
        source.width = width * 2;
        source.height = height * 2;
        const ctx = source.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.setTransform(2, 0, 0, 2, -2 * x, -2 * y);
        job.draw(ctx, tick / 8);
      }
      cache.delete(key);
      cache.set(key, source);
      if (cache.size > 256) cache.delete(cache.keys().next().value!);
      return {
        id, motion: job.motion,
        x,
        y,
        width,
        height,
        sortY: job.ground ? -0.5 : job.y,
        alpha: !job.ground && (occluded(job, actors)||walkableCartOverlapsActor(job,actors)) ? job.occludedAlpha ?? 0.48 : 1,
        source,
      };
    });
  const scenery: World['scenery'] = (ctx, camX, camY, sun, actors, W = BASE_W, H = BASE_H, time = 0) => {
    const visible = visibleJobs(camX, camY, W, H);
    const layers: DepthLayer[] = [];
    for (const j of visible) {
      const center = Math.round((j.x0 + j.x1) / 2);
      const radius = j.radius ?? 6;
      if (!j.ground) drawShadow(ctx, center - camX, j.y - camY, radius, sun);
      if (radius > 10) {
        ctx.save();
        ctx.translate(center - camX, j.y - camY);
        const length = Math.min(32, (j.y - j.y0) * 0.42);
        ctx.transform(1, 0, -sun * 1.15, 0.52, 0, 0);
        ctx.fillStyle = '#16102b44';
        ctx.beginPath();
        ctx.ellipse(0, length * 0.55, radius, length * 0.74, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const dim = !j.ground && (occluded(j, actors)||walkableCartOverlapsActor(j,actors));
      layers.push({
        y: j.ground ? -0.5 : j.y,
        draw: () => {
          ctx.save();
          ctx.translate(-camX, -camY);
          if (dim) ctx.globalAlpha = j.occludedAlpha ?? 0.48;
          j.draw(ctx, time);
          ctx.restore();
        },
      });
    }
    return layers;
  };
  return { ...context, districts, visibleDecorations, clearDecorationFrames: () => cache.clear(), scenery };
}
