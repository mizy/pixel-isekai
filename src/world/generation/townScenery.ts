import type { Assets, EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { TILE } from '../../data';
import { drawBuilding } from './buildings';
import { isForestWatchpost } from './forest-watchpost';
import { forestWatchpostJob } from './forest-watchpost-art';
import { forestWatchpostArt } from './forest-life-art';
import { isHerbWorkshop } from './herb-workshop';
import { herbWorkshopJob } from './herb-workshop-art';
import { southWaystationKind } from './south-waystation';
import { southWaystationBuildingJob } from './south-waystation-art';
import { outdoorBuildingArtJob } from './outdoor-building-art';
import { marketCartContact } from './town-threshold-art';
import { paintTownFountainWater } from './town-life-art';
import { townResidenceArt } from './town-residence-art';
import { ruralCottageArt } from './farm-road-life';
import { lakeResidenceArt } from './lake-life-art';
import { riverResidenceArt } from './river-life-art';
import type { worldLayout } from './layout';
import { terrainArt } from './terrainArt';
import { solidBottomPad, tileToWorld } from './tiles';
export type DrawJob = {
  occlude?: number;
  occludedAlpha?: number; // per-art override; walkable cart preserves hero silhouette
  radius?: number;
  ground?: true; // flat marks draw before all depth entities
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  y: number;
  motion?: 'wheel' | 'laundry' | 'town';
  draw: (c: CanvasRenderingContext2D, time: number) => void;
};
export function townScenery(
  layout: ReturnType<typeof worldLayout>,
  tileset: HTMLImageElement,
  env: EnvAssets | null,
  art?: Pick<Assets, 'decor' | 'lanes' | 'guild' | 'paving' | 'roomArt'>,
) {
  const { decor, lanes, guild, paving, roomArt } = art ?? {};
  const { buildings, fronts, walls, addLamp } = layout;

  // ---------- 13. 静态世界 HD 分块预渲染（3× 缓冲，按需渲染 + LRU 缓存） ----------
  // 单张 4608×4608 世界画布会在移动端爆内存；改为 16×16 瓦片分块（768×768 HD 缓冲，最多缓存 12 块）。
  const { tileSrcPx, turf } = terrainArt(tileset);
  const envHd = env?.hdScale ?? 3;

  // AI 环境美术只替换外观：按原建筑顺序把 house 序号映射到 env.houses（占地/门位/碰撞不变）
  const houseIndexByBuilding = new Map<Building, number>();
  let houseCounter = 0;
  for (const b of buildings) if (b.kind === 'house') houseIndexByBuilding.set(b, houseCounter++);
  const jobs: DrawJob[] = [];
  const entries: { x: number; y: number; width: number; door: number; guild: boolean }[] = [];
  for (const b of buildings) {
    if (isForestWatchpost(b)) {jobs.push(forestWatchpostArt(b,env)??forestWatchpostJob(b));continue;}
    if (isHerbWorkshop(b)) {jobs.push(outdoorBuildingArtJob(b,env) ?? herbWorkshopJob(b));continue;}
    if (southWaystationKind(b)) {jobs.push(outdoorBuildingArtJob(b,env) ?? southWaystationBuildingJob(b));continue;}
    const residence=townResidenceArt(b,env)??ruralCottageArt(b,env)??lakeResidenceArt(b,env)??riverResidenceArt(b,env);
    if(residence){
      jobs.push(residence.body);
      if(residence.smoke)jobs.push(residence.smoke);
      // Only the visual paving apron follows the closed decorative door.
      // Actual building footprint, door bindings and collisions remain intact.
      entries.push({x:(b.tx+b.tw/2)*TILE,y:(b.tz+b.th)*TILE,width:b.tw*TILE,door:residence.door,guild:false});
      continue;
    }

    const x = b.tx * TILE,
      y = b.tz * TILE;
    const aiSprite =
      b.kind === 'house'
        ? env?.houses?.[(houseIndexByBuilding.get(b) ?? 0) % Math.max(1, env.houses.length)]
        : env?.buildings?.[b.kind];
    const sw = aiSprite && aiSprite.img.naturalWidth ? aiSprite.img.naturalWidth / envHd : b.tw * TILE;
    const sh = aiSprite && aiSprite.img.naturalHeight ? aiSprite.img.naturalHeight / envHd : b.th * TILE + 40;
    const ax = x + (aiSprite?.ox ?? 0),
      ay = y + (aiSprite?.oy ?? 0);
    const base = (b.tz + b.th) * TILE;
    const bw = b.tw * TILE;
    const center = x + bw / 2;
    const house = b.kind === 'house';
    const customH =
      b.kind === 'tower' ? 200 : house ? Math.max(142, bw * 1.28) : b.kind === 'smithy' ? 166 : bw;
    const visualW = house ? Math.max(126, bw * 1.2) : b.kind === 'smithy' ? bw + 18 : bw;
    const left = x + (bw - visualW) / 2;
    const facade = guild && (b.kind === 'guild' || b.kind === 'tower' || b.kind === 'smithy');
    const shop = lanes && (b.kind === 'tavern' || b.kind === 'house');
    // 立面/商铺/小屋只固定高度，宽度按原图格宽高比推出（不拉伸变形）；贴地 drop 按同一比例换算。
    const facadeCell: readonly [number, number, number, number] | null = facade
      ? b.kind === 'tower'
        ? [86, 354, 222, 409]
        : [b.kind === 'guild' ? 10 : 396, 0, 370, 349]
      : null;
    const facadeH = customH;
    const facadeW = facadeCell ? (facadeH * facadeCell[2]) / facadeCell[3] : 0;
    const facadeDrop =
      facadeCell && guild
        ? (solidBottomPad(guild, facadeCell[0], facadeCell[1], facadeCell[2], facadeCell[3]) * facadeH) /
          facadeCell[3]
        : 0;
    const houseBlue = house && (houseIndexByBuilding.get(b) ?? 0) % 2 === 0;
    const shopCell: readonly [number, number, number, number] | null =
      shop && lanes
        ? b.kind === 'tavern'
          ? [251, 495, 249, 255]
          : houseBlue
            ? [510, 28, 222, 225]
            : [265, 28, 225, 238]
        : null;
    const shopH = customH + (house ? 7 : 0);
    const shopW = shopCell ? (shopH * shopCell[2]) / shopCell[3] : 0;
    const shopDrop =
      shopCell && lanes
        ? (solidBottomPad(lanes, shopCell[0], shopCell[1], shopCell[2], shopCell[3]) * shopH) / shopCell[3]
        : 0;
    const atlasLeft = facadeCell ? center - facadeW / 2 : shopCell ? center - shopW / 2 : left;
    const atlasW = facadeCell ? facadeW : shopCell ? shopW : visualW;
    if (shop || facade) {
      const offset = house && !houseBlue ? shopW * 0.23 : 0;
      entries.push({ x: center, y: base, width: bw, door: center + offset, guild: b.kind === 'guild' });
    }
    jobs.push({
      x0: Math.min(atlasLeft, ax),
      x1: Math.max(atlasLeft + atlasW, ax + sw),
      y0: Math.min(y, ay, facadeCell ? base - facadeH + facadeDrop : shopCell ? base - shopH + shopDrop : y),
      y1: Math.max(base + 12, ay + sh, facadeCell ? base + facadeDrop : shopCell ? base + shopDrop : 0),
      y: (b.tz + b.th) * TILE,
      radius: (b.tw * TILE) / 2,
      draw: (c) => {
        if (facadeCell && guild) {
          c.imageSmoothingEnabled = true;
          c.drawImage(
            guild,
            facadeCell[0],
            facadeCell[1],
            facadeCell[2],
            facadeCell[3],
            atlasLeft,
            base - facadeH + facadeDrop,
            facadeW,
            facadeH,
          );
          // Use the already loaded original interior compass-sword crest
          // over the existing exterior shield. No second image request,
          // new facade, source edits, geometry or physical interactions.
          if(b.kind==='guild'){
            const crest=roomArt?.['morningstar-guild']?.guild_shield_crest;
            if(crest&&crest.img.naturalWidth===crest.logicalWidth*3&&crest.img.naturalHeight===crest.logicalHeight*3){
              const fx=atlasLeft+(168-facadeCell[0])*facadeW/facadeCell[2];
              const fy=base-facadeH+facadeDrop+151*facadeH/facadeCell[3];
              c.drawImage(crest.img,crest.pad*3,crest.pad*3,crest.artWidth*3,crest.artHeight*3,
                fx,fy,60*facadeW/facadeCell[2],73*facadeH/facadeCell[3]);
            }
          }
        } else if (shopCell && lanes) {
          c.imageSmoothingEnabled = true;
          if (b.kind === 'tavern')
            c.drawImage(
              lanes,
              shopCell[0],
              shopCell[1],
              shopCell[2],
              shopCell[3],
              atlasLeft,
              base - shopH + shopDrop,
              shopW,
              shopH,
            );
          else
            cottage(
              c,
              lanes,
              shopCell[0],
              shopCell[1],
              shopCell[2],
              shopCell[3],
              atlasLeft,
              base,
              shopW,
              shopH,
            );
        } else drawBuilding(c, b, env, houseIndexByBuilding.get(b) ?? 0);
      },
    });
  }
  // 同一套坐标供遮挡排序、阴影和世界分块使用。装饰集中在广场边缘，给主路让行。
  function market(cell: number, x: number, y: number, w: number, h = w, walkableCart = false, animatedFountain = false) {
    if (!decor) return;
    const img = decor;
    const sx = (cell % 4) * 160,
      sy = Math.floor(cell / 4) * 160;
    // 按每格实际的半透明底边量出下移量，树木/货车/花丛都不再悬空。
    const drop = (solidBottomPad(img, sx, sy, 160, 160) / 160) * h;
    if (walkableCart) jobs.push(marketCartContact(x,y,w));
    jobs.push({
      x0: x - w / 2,
      x1: x + w / 2,
      y0: y - h + drop,
      y1: y + drop,
      y,
      radius: w * 0.34,
      ...(walkableCart ? {occludedAlpha:0.26} : {}),
      ...(animatedFountain ? {motion:'town' as const} : {}),
      draw(c,t) {
        c.imageSmoothingEnabled = true;
        c.drawImage(img, sx, sy, 160, 160, x - w / 2, y - h + drop, w, h);
        if(animatedFountain)paintTownFountainWater(c,x,y,drop,t);
      },
    });
  }
  // 建筑格号、中心列、门槛行、实体宽度、屋顶高度。北门两侧实心，门洞对准官道。
  // 固定门槛，只拉开底层檐口与地面的间距。屋顶、窗台和牌匾按原图高度绘制。
  function cottage(
    c: CanvasRenderingContext2D,
    atlas: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    left: number,
    base: number,
    w: number,
    h: number,
  ) {
    // 整张一次绘制：上下不再分段缩放，避免墙面在约 2/3 高处出现横向错位楞。
    // 底边半透明羽化按同一比例下移，墙脚/门槛仍落到地面锚点。
    const drop = (solidBottomPad(atlas, sx, sy, sw, sh) * h) / sh;
    c.drawImage(atlas, sx, sy, sw, sh, left, base - h + drop, w, h);
  }
  // 各正面格的高度；宽度一律由 lanes 原图格宽高比反推（不拉伸变形）。
  const frontHeights: Partial<Record<number, number>> = {
    0: 155,
    1: 139,
    2: 138,
    3: 114,
    4: 89,
    5: 82,
    8: 130,
  };
  if (lanes) {
    for (const [cell, tx, tz, tiles, high] of fronts) {
      const gate = cell === 6;
      const x = tileToWorld(tx),
        y = (tz + 1) * TILE;
      const col = cell % 3,
        row = Math.floor(cell / 3);
      const sx = [0, 251, 500][col],
        sy = [0, 272, 495][row];
      const sw = [251, 249, 255][col],
        sh = [267, 211, 255][row];
      // 门槛固定。只定高度，宽度按原图格宽高比推出（北门 cell 6 也恢复原比例）。
      const height = frontHeights[cell] ?? high * TILE;
      const extra = cell === 1 ? 10 : cell === 2 ? 5 : cell === 8 ? 8 : 0;
      const totalH = height + extra;
      const width = (totalH * sw) / sh;
      if (!gate && cell !== 4 && cell !== 5) {
        const offset = cell === 1 ? 0.21 : cell === 8 ? 0.23 : cell === 3 ? -0.12 : 0;
        entries.push({ x, y, width: tiles * TILE, door: x + offset * width, guild: false });
      }
      // 整张绘制的店面量出底边半透明行数，按同一比例把门槛落到地面。
      const drop = (solidBottomPad(lanes, sx, sy, sw, sh) * totalH) / sh;
      jobs.push({
        x0: x - width / 2,
        x1: x + width / 2,
        y0: y - totalH,
        y1: y + drop,
        y,
        radius: width * 0.42,
        occlude: tiles * TILE * 0.49,
        motion: cell === 5 ? 'wheel' : undefined,
        draw(c, time) {
          c.imageSmoothingEnabled = true;
          if (extra) cottage(c, lanes, sx, sy, sw, sh, x - width / 2, y, width, totalH);
          else c.drawImage(lanes, sx, sy, sw, sh, x - width / 2, y - totalH + drop, width, totalH);
          if (cell === 5) {
            // 水轮的轮缘保留在原建筑上，转动轮芯和辐条（跟随整栋下移的落位与统一比例）。
            c.translate(x + width * 0.257, y - height * 0.302 + drop);
            c.save();
            c.scale(((width / sw) * 71) / 24, ((totalH / sh) * 84) / 24);
            c.rotate(time * Math.PI / 4);
            c.beginPath();
            c.arc(0, 0, 11.6, 0, Math.PI * 2);
            c.clip();
            c.drawImage(lanes, 657, 366, 71, 84, -12, -12, 24, 24);
            c.restore();
            for (let i = 0; i < 7; i++) {
              const t = (time * 1.625 + i / 7) % 1;
              c.fillStyle = i % 2 ? '#89def5' : '#ddffff';
              c.fillRect(-7 - t * 10, height * 0.24 + t * 6 - 4 * Math.sin(t * Math.PI), 1.4, 1);
            }
          }
        },
      });
      // 火把跟随贴地下移量，保持在墙面同一位置。
      if (!gate) addLamp(x + width * 0.22, y - height * 0.27 + drop, 'torch', [255, 166, 64], 29, 0.52);
    }
  }
  if (guild && lanes) {
    for (const { tx, tz, tw, th } of walls) {
      if (th > 1) {
        const x=tx*TILE, top=tz*TILE, len=th*TILE;
        const tower=layout.towers.find(t=>t.tx===tx && (t.tz===tz-1 || t.tz===tz));
        jobs.push({
          x0:x-2, x1:x+TILE+2, y0:top-20, y1:top+len, y:top+len-1,
          draw(c) {
            c.imageSmoothingEnabled=true;
            if (tower) {
              // 首段从塔基开始，保留塔窗和实际脚点深度。
              c.beginPath();
              c.rect(x-2,(tower.tz+1)*TILE,TILE+4,len);
              c.clip();
            }
            // 沿纵深铺石面，垛口单独绘制，花藤与正面石砖保持朝上。
            c.fillStyle='#393141';
            c.fillRect(x-1,top-18,TILE+2,len+1);
            for(let i=0;i<th;i++){
              const y=top+i*TILE-18;
              c.drawImage(guild,510,652,61,68,x,y,TILE,TILE+1);
              c.drawImage(guild,438,611,32,23,x+1,y,TILE-2,8);
            }
            c.drawImage(guild,391,642,61,96,x,top+len-18,TILE,18);
          },
        });
        continue;
      }
      const x = tx * TILE,
        y = (tz + 1) * TILE,
        width = tw * TILE;
      const wallDrop = (solidBottomPad(guild, 391, 606, 355, 137) * 36) / 137;
      jobs.push({
        x0: x,
        x1: x + width,
        y0: y - 36 + wallDrop,
        y1: y + wallDrop,
        y: y - 1,
        radius: 40,
        draw(c) {
          c.imageSmoothingEnabled = true;
          c.drawImage(guild, 391, 606, Math.round(355*tw/6), 137, x - 1, y - 36 + wallDrop, width + 2, 36);
        },
      });
    }
    for (const {tx,tz} of layout.towers) {
      const x=tileToWorld(tx), y=(tz+1)*TILE;
      jobs.push({
        x0:x-14,x1:x+14,y0:y-56,y1:y,y:y+1,occlude:13,
        draw(c) {
          c.imageSmoothingEnabled=true;
          c.drawImage(guild,391,611,102,129,x-12,y-31,24,31);
          c.drawImage(lanes,23,508,82,76,x-14,y-56,28,26);
          c.drawImage(lanes,39,584,50,30,x-8.5,y-30,17,10);
        },
      });
    }
  }
  // 北街晾衣绳，衣料底边受风摆动。
  if (lanes) {
    const x = tileToWorld(168.5),
      y = tileToWorld(138.5);
    jobs.push({
      x0: x,
      x1: x + 78,
      y0: y - 26,
      y1: y,
      y,
      radius: 2,
      motion: 'laundry',
      draw(c, time) {
        c.fillStyle = '#492b2a';
        for (const post of [x, x + 76]) c.fillRect(post, y - 24, 2, 24);
        c.strokeStyle = '#503334';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x, y - 23);
        c.quadraticCurveTo(x + 38, y - 16, x + 77, y - 23);
        c.stroke();
        for (const [i, color] of ['#fff5cf', '#7bb1bb', '#df8876', '#fff3d6'].entries()) {
          const left = x + 8 + i * 17,
            top = y - 20 - Math.abs(i - 1.5) * 1.5;
          const drift = Math.sin(time * Math.PI / 2 + i) * 1.7;
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(left, top);
          c.lineTo(left + 12, top);
          c.lineTo(left + 12 + drift, top + 12);
          c.lineTo(left + drift, top + 12);
          c.fill();
          c.fillStyle = '#705348';
          c.fillRect(left + 2, top - 1, 1, 3);
          c.fillRect(left + 9, top - 1, 1, 3);
        }
      },
    });
  }
  // 桥栏位于桥面外侧，保留中间三格全宽通行。
  for (const [column, side] of [
    [158, -1],
    [161, 1],
    [166, -1],
    [168, 1],
  ]) {
    const x = column * TILE + side * 1.5,
      y = 173 * TILE;
    jobs.push({
      x0: x - 3,
      x1: x + 3,
      y0: y - 7,
      y1: y + 65,
      y: y + 64,
      radius: 1,
      draw(c) {
        c.fillStyle = '#3b2430';
        c.fillRect(x - 2, y - 6, 4, 70);
        c.fillStyle = '#ab6a3e';
        c.fillRect(x - 1, y - 6, 2, 70);
        for (let i = 0; i <= 4; i++) {
          const top = y + i * 16 - 8;
          c.fillStyle = '#4e2b26';
          c.fillRect(x - 3, top, 6, 9);
          c.fillStyle = '#c4874e';
          c.fillRect(x - 2, top + 1, 4, 6);
          c.fillStyle = '#f5c974';
          c.fillRect(x - 2, top, 4, 2);
        }
      },
    });
  }
  return {
    ...layout,
    tileset, env, decor, lanes, guild, paving,
    tileSrcPx, turf, envHd, jobs, entries, market,
  };
}
