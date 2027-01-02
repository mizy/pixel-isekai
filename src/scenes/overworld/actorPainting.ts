import {chapterScenery,chapterCast} from './chapterPainting';
import {chapterActivity} from './chapterActors';
import { arrowRain,airLight,chargeLight,paintChapter,paintDeparture } from '../../animation';
import { createEliteDust } from './eliteDust';
import { paintProtection } from './protection';
import { ACTION_SAMPLING,canEquipShield,clothingCuts, clothingLook, wildKind } from '../../data';
import { wildWarning } from './wildWarning';
import { drawDiscoveryName, fieldWarning } from './fieldWarning';
import { wolfWarning } from './wolfWarning';
import { townWeather } from '../../data';
import {
  speakerPose, createCastFrames,
  drawActor,
  frameAttachment,
  sampleActorRig,
  sampleActorAttachment,
  battlePose, paintMonsterAction, paintPounce,
} from '../../animation';
import { residentCell, drawPickup } from '../../assets';
import { eliteZone, COLOR, ELITE_STRIKE, FOREST_TRAVELER_ID, forestTravelerPresentation, POIS, TILE } from '../../data';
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
    | 'mode' | 'dialogue' | 'uiTime'
    | 'areaId'
    | 'viewW'
    | 'viewH'
    | 'npcs'
    | 'monsters'
    | 'motionTime'
    | 'exits'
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
    | 'heroCell' | 'charging' | 'heavy' | 'attackAim' | 'swingContact' | 'kick' | 'defense'
    | 'dash'
    | 'down' | 'input'
    | 'weaponDef' | 'starStaff' | 'flameCast'
    | 'lockTarget'
    | 'monsterCenterY'
    | 'pickups'
  >,
) {
  const eliteDust = createEliteDust();
  const castFrame = createCastFrames();

  function renderDepthEntities(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    overlay = false,
  ): void {
    if(session.areaId!=='faded-valley')chapterScenery(ctx,session,camX,camY);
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
    const speaking=session.mode==='dialogue'?speakerPose(session.dialogue,session.uiTime):undefined;
    for (const n of npcs) {
      list.push({
        y: n.y,
        draw: () => {
          const {view,action:motion}=chapterActivity(n.id,n.moving,n.dir,session.player.x-n.x,session.player.y-n.y);
          const cell=residentCell(session.assets.actors,n);
          const expression=speaking && speaking.cell===cell?speaking.expression:undefined;
          if (!overlay && (!motion||n.customClip||n.flashT>0||!paintChapter(ctx,session.assets.actors,n.id,view,motion,
            session.time+n.phase,n.x-camX,n.y-camY,.5*WORLD_ACTOR_SCALE,undefined,expression)))
            drawActor(
              ctx,
              cell,
              n.x - camX,
              n.y - camY,
              {
                sheets: session.assets.actors,
                expression,dir: n.dir,
                time: session.time,
                phase: n.phase,
                stride: n.animT,
                moving: n.moving,
                aimAngle: session.assets.actors?.skins?.[cell] ? n.moveAngle : undefined,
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
    if (!overlay) for (const exit of session.exits ?? []) {
      if (onScreen(exit)) list.push({ y:exit.y, draw: () => paintDeparture(ctx, session.assets.sprites, exit, camX, camY) });
    }
    for (const m of monsters) {
      list.push({
        y: m.y,
        draw: () => {
          paintMonsterAction(ctx, overlay ? null : session.assets.sprites, m, {
            width: session.viewW,
            height: session.viewH,
            time: session.motionTime ?? session.time,
            camX,
            camY,
            night,
          });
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
    chapterCast(ctx,session,camX,camY);
    const jump=session.jump,hold=session.charging,weapon=session.weaponDef();
    if(session.assets.actors&&((weapon&&(hold||jump?.attack))||session.flameCast)&&!session.suppressImpacts){
      const origin={x:session.player.x-camX,y:session.player.y-camY};
      const pose=heroPose(),a=pose.aimAngle??0;
      const rig=sampleActorRig(session.assets.actors,session.heroCell(),pose,origin,WORLD_ACTOR_SCALE)?.live;
      if(rig&&session.flameCast&&pose.cast!==undefined&&pose.cast<ACTION_SAMPLING.castWindup)
        chargeLight(ctx,rig.cast,.54,pose.cast/ACTION_SAMPLING.castWindup,'#ff8b39',session.time,'wand',a);
      if(rig&&weapon&&hold&&hold.elapsed>.12)
        chargeLight(ctx,rig.cast,.54,hold.elapsed/hold.profile.seconds,weapon.accent,session.time,weapon.family,a);
      if(rig&&weapon&&jump?.attack&&(jump.volley||canEquipShield(weapon.id))){
        const v=jump.volley;
        if(v)arrowRain(ctx,v.x-camX,v.y-camY,jump.radius??45,-jump.t,v.angle,weapon.accent,session.lowDetail);
        airLight(ctx,rig.nearHand,origin,1-jump.t/jump.total,v?.angle??a,
          {x:v?v.x-camX:origin.x,y:(v?v.y-camY:origin.y)-10,radius:jump.radius??36,start:pose.airStart??0},!!v,weapon.accent);
      }
    }
    // Draw on both Canvas and GPU overlay after depth ordering: keep the windup
    // visible even in dense foliage.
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
      const zone=eliteZone(m);
      const x=zone.x-camX,y=zone.y-camY;
      const progress = Math.max(0, Math.min(1, 1 - m.eliteWindup / ELITE_STRIKE.windup));
      eliteDust(ctx,x,y,zone.radius,progress,session.lowDetail);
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
    const j=session.jump;
    const airStart=j?.travelTime?1-j.travelTime/j.total:0;
    const speaking=session.mode==='dialogue'?speakerPose(session.dialogue,session.uiTime):undefined;
    return {flameCast:session.flameCast,expression:speaking && speaking.cell<2?speaking.expression:undefined,airStart,...battlePose(session.player, {
      starStaff:session.starStaff,
      clothing:clothingLook(session.equipment?.kit),
      wardrobe:clothingCuts(session.equipment?.kit),
      time:session.motionTime ?? session.time,weapon:session.weaponDef()?.id,offhand:session.equipment?.offhand,castFrame,
      sprint: session.player.moving,
      charging:session.charging,heavy:session.heavy,
      jumpAttack:session.jump?.attack,
      jump:session.jump?1-session.jump.t/session.jump.total:undefined,
      aimAngle: session.dash ? Math.atan2(session.dash.vy, session.dash.vx) : j?.volley?.angle??session.attackAim,
      dash:session.dash?dirFromVec(session.dash.vx,session.dash.vy):undefined,
      pending:session.pendingSkill,hit:session.swingContact,kick:session.kick,defense:session.defense,
    })};
  }

  /** 高亮血条与名称标识锁定目标，保留角色周围的动作空间。 */
  function renderLockOn(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const t = session.lockTarget;
    if (!t || t.dead) return;
    const sx = Math.round(t.x - camX);
    const sy = Math.round(session.monsterCenterY(t) - camY);
    if (sx < -48 || sx > session.viewW + 48 || sy < -48 || sy > session.viewH + 48) return;
    if (t.kind === 'goblin_king' && t.bossActive) return;
    const rr = t.kind === 'goblin_king' ? 26 : 15;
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
