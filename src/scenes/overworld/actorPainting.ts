import { paintProtection } from './protection';
import { wildKind } from '../../data';
import { wildWarning } from './wildWarning';
import { drawDiscoveryName, fieldWarning } from './fieldWarning';
import { wolfWarning } from './wolfWarning';
import { townWeather } from '../../data';
import {
  createCastFrames,
  drawActor,
  frameAttachment,
  sampleActorRig,
  sampleActorAttachment,
  battlePose, wolfMotion, paintPounce,
} from '../../animation';
import { residentCell, drawMonsterSprite, drawPickup } from '../../assets';
import { COLOR, ELITE_STRIKE, FOREST_TRAVELER_ID, forestTravelerPresentation, POIS, TILE } from '../../data';
import { createBladePainting } from './bladePainting';
import { ST } from '../../data';
import * as UI from '../../ui';
import { drawPoiSprite,wildernessCampPoiArt } from '../../world';
import { WORLD_ACTOR_SCALE } from './scene';
function dirFromVec(dx: number, dy: number) {
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
}
import type { Presentation } from '../overworld/presentation';

export function createActorPainting(
  session: Pick<
    Presentation,
    | 'areaId'
    | 'viewW'
    | 'viewH'
    | 'npcs'
    | 'monsters'
    | 'player'
    | 'hours'
    | 'world'
    | 'renderStrongholdAnchors'
    | 'assets'
    | 'time'
    | 'renderNpcDecor'
    | 'nightFactor'
    | 'poiFound'
    | 'drawHeroSprite'
    | 'quest'
    | 'equipment'
    | 'side'
    | 'hasAdventurerOutfit'
    | 'flags'
    | 'suppressImpacts'
    | 'arcFx'
    | 'lowDetail'
    | 'jump'
    | 'pendingSkill'
    | 'heroCell' | 'swingContact' | 'defense'
    | 'dash'
    | 'down' | 'input'
    | 'weaponDef'
    | 'lockTarget'
    | 'monsterCenterY'
    | 'pickups'
  >,
) {
  const castFrame = createCastFrames();

  function renderDepthEntities(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    overlay = false,
  ): void {
    const onScreen = (a: { x: number; y: number }) =>
      a.x > camX - 54 &&
      a.x < camX + session.viewW + 54 &&
      a.y > camY - 40 &&
      a.y < camY + session.viewH + 70;
    const npcs = session.npcs.filter(onScreen);
    const monsters = session.monsters.filter((m) => !m.dead && onScreen(m));
    const actors = [session.player, ...npcs, ...monsters];
    const sun = Math.cos((session.hours * Math.PI) / 12 + Math.PI / 2);
    const list: { y: number; draw: () => void }[] = overlay
      ? []
      : [...session.world.scenery(ctx, camX, camY, sun, actors, session.viewW, session.viewH, session.time)];
    if (!overlay) session.renderStrongholdAnchors(ctx, camX, camY);
    // 角色的脚下椭圆影子由 playFrames / drawEntitySprite 各自绘制，避免重复叠一层带日照偏移的影子。
    for (const n of npcs) {
      list.push({
        y: n.y,
        draw: () => {
          if (!overlay)
            drawActor(
              ctx,
              residentCell(session.assets.actors, n),
              n.x - camX,
              n.y - camY,
              {
                sheets: session.assets.actors,
                dir: n.dir,
                time: session.time,
                phase: n.phase,
                stride: n.animT,
                moving: n.moving,
                customClip: n.customClip,
                flash: n.flashT > 0,
              },
              WORLD_ACTOR_SCALE,
            );
          session.renderNpcDecor(ctx, n, camX, camY);
        },
      });
    }
    const night = session.nightFactor();
    for (const m of monsters) {
      list.push({
        y: m.y,
        draw: () => {
          // WebGPU renders every monster kind as depth sprites; only the Canvas fallback draws them.
          if (!overlay) {
            if (m.kind === 'forest_wolf') {
              ctx.save();
              const pose=wolfMotion(m),x=m.x-camX,y=m.y-camY;
              ctx.translate(x,y);ctx.scale(pose.width,pose.height);ctx.translate(-x,-y);
            }
            drawMonsterSprite(ctx, session.assets.sprites, m, {
              width: session.viewW,
              height: session.viewH,
              time: session.time,
              camX,
              camY,
              night,
            });
            if (m.kind === 'forest_wolf') ctx.restore();
          }
          const eliteLocked = m.elite && m === session.lockTarget;
          // The lock overlay already owns the selected elite's name and HP bar.
          if (!eliteLocked && m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - (m.kind === 'eraser' ? 40 : 38);
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'guard' ? '#ffb066' : m.elite ? '#ffd45a' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
            ctx.fillStyle = '#ffb3b3';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 1);
          }
          if (m.elite && !eliteLocked) {
            const esx = Math.round(m.x - camX);
            const esy =
              Math.round(m.y - camY) -
              (m.kind === 'eraser' ? 52 : 50) +
              Math.round(Math.sin(session.time * 3 + m.phase) * 1.5);
            UI.drawText(ctx, m.name, esx, esy, 10, '#ffd45a', 'center', 700, false);
          }
        },
      });
    }
    // 沿路发现点（v1.4）：动态绘制，宝箱/旅人随状态换外观
    if (session.areaId !== 'faded-valley') for (const def of POIS) {
      const x = (def.tx + 0.5) * TILE;
      const y = (def.tz + 0.5) * TILE;
      if (x < camX - 90 || x > camX + session.viewW + 90 || y < camY - 90 || y > camY + session.viewH + 90)
        continue;
      const opened = !!session.poiFound[def.id]?.opened;
      const display = def.id === FOREST_TRAVELER_ID ? forestTravelerPresentation(session.poiFound[def.id]?.travelerOutcome) : def;
      list.push({
        y,
        draw: () => {
          if (!overlay) drawPoiSprite(ctx, display.kind, x, y + 8, opened, session.time,wildernessCampPoiArt(session.assets?.env??null,def.id));
          const near = Math.hypot(x - session.player.x, y - session.player.y) < 56;
          if (near) drawDiscoveryName(ctx,display.name,x,y-38,monsters,camX,camY);
        },
      });
    }
    list.push({
      y: session.player.y,
      draw: () => {
        if (overlay) return;
        session.drawHeroSprite(ctx, camX, camY);
        const p=session.player;
        if (p.barrierT>0 || p.starlightT>0 && p.starlightCharges>0) {
          const sheets=session.assets.actors;
          const rig=p.starlightT>0 && sheets ?
            sampleActorRig(sheets,session.heroCell(),heroPose(),p,WORLD_ACTOR_SCALE) : undefined;
          const center=rig?.live?.chest ?? (rig ? frameAttachment(rig.body) : {x:p.x,y:p.y-14});
          paintProtection(ctx,p,session.time,camX,camY,center,false);
        }
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();
    // Draw on both Canvas and GPU overlay after depth ordering: dense
    // foliage cannot hide the danger radius or the explicit action prompt.
    for (const m of monsters) {
      if (wildKind(m.kind)) {
        wildWarning(ctx,m.kind,m,camX,camY,session.world.isSolidAt);
        continue;
      }
      if (m.fieldBoss) {
        fieldWarning(ctx,m,camX,camY);
        continue;
      }
      if (m.kind === 'forest_wolf' && !m.eliteWindup) {
        paintPounce(ctx,m,camX,camY);
        wolfWarning(ctx,m,camX,camY);
        continue;
      }
      if (!m.elite || (m.role ?? 'normal') !== 'normal' || !(m.eliteWindup && m.eliteWindup > 0)) continue;
      const x = m.x - camX, y = m.y - camY;
      const progress = Math.max(0, Math.min(1, 1 - m.eliteWindup / ELITE_STRIKE.windup));
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, ELITE_STRIKE.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239,93,67,0.18)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffb675';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, ELITE_STRIKE.radius - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff634e';
      ctx.stroke();
      UI.drawText(ctx, '蓄力重击 · 闪避', x, y + ELITE_STRIKE.radius + 2, 10, '#ffe4a2', 'center', 800);
      ctx.restore();
    }
  }

  function renderNpcDecor(
    ctx: CanvasRenderingContext2D,
    n: Presentation['npcs'][number],
    camX: number,
    camY: number,
  ): void {
    const sx = Math.round(n.x - camX);
    const sy = Math.round(n.y - camY);
    if (sx < -30 || sy < -50 || sx > session.viewW + 30 || sy > session.viewH + 50) return;
    const near = Math.hypot(n.x - session.player.x, n.y - session.player.y) < 38;
    const {open,rain}=townWeather(session.hours);
    if(n.id==='geln' && open && !rain) {
      const swing=session.time%1;
      ctx.fillStyle='#acb2c1';
      ctx.fillRect(sx+9,sy-10-Math.round(12*Math.sin(swing*3.14)),7,5);
      ctx.fillStyle='#ffa64b';
      if(swing<0.32) for(let i=0;i<5;i++)
        ctx.fillRect(sx+12+(i-2)*swing*22,sy-7-swing*(25+i*6),2,2);
    }
    const call = rain && n.wander ? '快去檐下！' :
      n.id==='balo' ? (open?'新货到！来瞧瞧':'打烊了') :
      n.id==='geln' ? (open?'叮！':'夜里也接急单') :
      n.id==='rosa' ? (session.quest.totalKills ? '听说画师打退了魔物！':'今晚谁来讲故事？') : '';
    if(call && !near && session.time%6<3) UI.drawText(ctx,call,sx,sy-57,9,'#ffe8af','center',700);
    let mark: string | null = null;
    if (n.id === 'mira' && (session.quest.stage === ST.WAKE || session.quest.stage === ST.REPORT)) mark = '!';
    if (n.id === 'aila' && session.quest.stage === ST.AILA) mark = '!';
    if (n.id === 'geln' && session.quest.stage === ST.GEAR && !session.equipment.sword) mark = '!';
    const ferryQuest = n.id === 'geln' && session.quest.stage >= ST.CLEAR && session.side === 'idle';
    if (ferryQuest) mark = '!';
    if (n.id === 'lily' && session.quest.stage === ST.GEAR && !session.hasAdventurerOutfit()) mark = '!';
    if (n.id === 'luna' && session.quest.stage === ST.GEAR && !session.flags.fireLearned) mark = '!';
    if (n.id === 'rosa' && session.player.hp < session.player.maxHp && !mark) mark = '…';
    if (mark) {
      const bob = Math.round(Math.sin(session.time * 3 + n.x) * 1.5);
      const my = sy - 43 + bob;
      ctx.fillStyle = '#0b0c1a';
      ctx.fillRect(sx - 6, my - 1, 12, 14);
      ctx.fillStyle = ferryQuest ? COLOR.sideQuest : COLOR.gold;
      ctx.fillRect(sx - 5, my, 10, 12);
      ctx.fillStyle = '#3a2a10';
      ctx.fillRect(sx - 4, my + 1, 8, 10);
      UI.drawText(
        ctx,
        mark === '!' ? '!' : mark,
        sx,
        my + 1,
        10,
        ferryQuest ? COLOR.sideQuest : mark === '!' ? '#ffe89a' : '#ffc4cc',
        'center',
        800,
        false,
      );
    }
    if (near && !n.wander && !mark && session.player.y > n.y - 10) {
      UI.drawText(ctx, n.name, sx, sy - 46, 10, '#f7f5ec', 'center', 700);
    }
  }

  function drawHeroSprite(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = session.player;
    drawActor(
      ctx,
      session.heroCell(),
      p.x - camX,
      p.y - camY,
      {
        sheets: session.assets.actors,
        ...heroPose(),
        sword: p.attackT > 0 || session.jump || session.dash ? session.weaponDef()?.color : undefined,
      },
      WORLD_ACTOR_SCALE,
    );
  }

  function heroPose() {
    return battlePose(session.player, {
      time:session.time,weapon:session.weaponDef()?.id,castFrame,
      sprint: session.player.moving && (session.down('shift') || session.input.isSprinting()),
      jump:session.jump?1-session.jump.t/session.jump.total:undefined,
      dash:session.dash?dirFromVec(session.dash.vx,session.dash.vy):undefined,
      pending:session.pendingSkill,hit:session.swingContact,defense:session.defense,
    });
  }

  /** 自动锁定目标：金色准星 + 高亮血条 + 名称 */
  function renderLockOn(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const t = session.lockTarget;
    if (!t || t.dead) return;
    const sx = Math.round(t.x - camX);
    const sy = Math.round(session.monsterCenterY(t) - camY);
    if (sx < -48 || sx > session.viewW + 48 || sy < -48 || sy > session.viewH + 48) return;
    const pulse = 0.5 + 0.5 * Math.sin(session.time * 7);
    const rr = t.kind === 'goblin_king' ? 26 : 15;
    ctx.strokeStyle = `rgba(255,212,90,${(0.7 + 0.3 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2;
    const L = 6;
    for (const [ox, oy, dx, dy] of [
      [-rr, -rr, 1, 1],
      [rr, -rr, -1, 1],
      [-rr, rr, 1, -1],
      [rr, rr, -1, -1],
    ] as [number, number, number, number][]) {
      ctx.beginPath();
      ctx.moveTo(sx + ox + dx * L, sy + oy);
      ctx.lineTo(sx + ox, sy + oy);
      ctx.lineTo(sx + ox, sy + oy + dy * L);
      ctx.stroke();
    }
    // 首领已有常驻阶段血条，仅保留锁定框，避免挡住王冠和重砸预警。
    if (t.kind === 'goblin_king' && t.bossActive) return;
    ctx.fillStyle = `rgba(255,232,154,${(0.75 + 0.25 * pulse).toFixed(2)})`;
    const ay = sy - rr - 14 - Math.round(pulse * 2);
    ctx.fillRect(sx - 1, ay - 4, 3, 3);
    ctx.fillRect(sx - 3, ay - 1, 7, 3);
    ctx.fillRect(sx - 1, ay + 2, 3, 3);
    const bw = t.kind === 'goblin_king' ? 44 : 28;
    const bx = sx - Math.floor(bw / 2);
    const by = sy - rr - 8;
    ctx.fillStyle = 'rgba(8,9,20,0.88)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#4a1f26';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(bx, by, Math.round(bw * Math.max(0, Math.min(1, t.hp / t.maxHp))), 4);
    ctx.fillStyle = '#fff6c0';
    ctx.fillRect(bx, by, Math.round(bw * Math.max(0, Math.min(1, t.hp / t.maxHp))), 1);
    UI.drawText(ctx, t.name, sx, by - 12, 9, '#ffe89a', 'center', 700, false);
  }

  function renderPickups(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pk of session.pickups) {
      const sx = Math.round(pk.x - camX);
      const sy = Math.round(pk.y - camY) + Math.round(Math.sin(pk.bob) * 2);
      if (sx < -10 || sy < -10 || sx > session.viewW + 10 || sy > session.viewH + 10) continue;
      const fade = pk.life < 5 && Math.floor(pk.life * 6) % 2 === 0;
      if (fade) continue;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(sx - 4, Math.round(pk.y - camY) + 1, 8, 2);
      drawPickup(ctx, pk.kind, sx, sy);
    }
  }
  return {
    heroPose,
    heroCastOrigin() {
      return sampleActorAttachment(
        session.assets.actors, session.heroCell(), heroPose(), session.player, WORLD_ACTOR_SCALE, 'cast',
      );
    },
    renderDepthEntities,
    renderNpcDecor,
    renderSlash: createBladePainting(session,heroPose),
    drawHeroSprite,
    renderLockOn,
    renderPickups,
  };
}
