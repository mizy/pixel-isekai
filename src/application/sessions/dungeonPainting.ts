import { drawMonsterSprite } from '../../assets';
import { ACTIVE_SKILL_BY_ID, H, SKILL_SLOT_LABELS, W } from '../../data';
import type { DungeonHudView } from '../../ui';
import * as UI from '../../ui';
import { drawDungeonDeadOverlay, drawDungeonHud } from '../../ui';
import type { PlayState } from './state';

export function createDungeonPainting(
  session: Pick<
    PlayState,
    | 'dungeon'
    | 'worldTransform'
    | 'viewX'
    | 'viewY'
    | 'portrait'
    | 'viewW'
    | 'viewH'
    | 'time'
    | 'player'
    | 'assets'
    | 'drawHeroSprite'
    | 'renderSlash'
    | 'renderLockOn'
    | 'renderPickups'
    | 'renderProjectiles'
    | 'renderParticles'
    | 'renderFloaters'
    | 'panelTransform'
    | 'glitchT'
    | 'mode'
    | 'dungeonExitPrompt'
    | 'input'
    | 'hintBarT'
    | 'skillSlots'
    | 'skillCooldown'
    | 'activeSkillUnlocked'
    | 'weaponDef'
    | 'hudTransform'
    | 'screenH'
    | 'hudTop'
    | 'toasts'
    | 'dialogue'
    | 'buildInventory'
    | 'renderPause'
    | 'deathT'
    | 'fadeIn'
  >,
) {
  // ---------- 地牢渲染 ----------
  function renderDungeon(ctx: CanvasRenderingContext2D, overlay = false): void {
    const d = session.dungeon;
    if (!d) {
      ctx.fillStyle = '#05060d';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    session.worldTransform(d.data.width, d.data.height);
    const camX = session.viewX,
      camY = session.viewY;
    if (session.portrait) {
      // 地牢仅有 320 格像素高，边界外延续暗色砖墙，保持战斗视距。
      ctx.fillStyle = '#101025';
      if (!overlay) ctx.fillRect(0, 0, session.viewW, session.viewH);
      ctx.fillStyle = '#191932';
      for (let row = Math.floor(camY / 12); row * 12 < camY + session.viewH; row++) {
        if (row >= 0 && row * 12 + 12 <= d.data.height) continue;
        for (let x = -(camX % 24) - 24; x < session.viewW; x += 24)
          ctx.fillRect(x + (row & 1) * 12, row * 12 - camY, 23, 11);
      }
    }
    if (!overlay) ctx.drawImage(d.data.staticCanvas, -camX, -camY);
    ctx.fillStyle = 'rgba(4,6,18,0.34)';
    ctx.fillRect(0, 0, session.viewW, session.viewH);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of d.data.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY;
      if (lx < -l.r || ly < -l.r || lx > session.viewW + l.r || ly > session.viewH + l.r) continue;
      const flick = 0.86 + 0.14 * Math.sin(session.time * 9 + l.x * 0.13);
      const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.34 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.13 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    {
      const px = Math.round(session.player.x - camX);
      const py = Math.round(session.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 36);
      g.addColorStop(0, 'rgba(120,225,255,0.2)');
      g.addColorStop(1, 'rgba(100,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 36, py - 36, 72, 72);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Boss 蓄力预警
    if (d.boss && !d.boss.dead && (d.boss.bossTelegraph ?? 0) > 0) {
      const b = d.boss;
      const bx = b.x - camX;
      const by = b.y - camY;
      const ph = b.bossPhase ?? 1;
      const pulse = 0.3 + 0.22 * Math.sin(session.time * 20);
      if (b.bossMove === 'slam') {
        const r = ph >= 3 ? 50 : 44;
        ctx.fillStyle = `rgba(255,80,80,${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,170,120,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (b.bossMove === 'volley') {
        ctx.strokeStyle = `rgba(255,122,217,${(0.45 + pulse).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, 32 + pulse * 24, 24 + pulse * 16, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.bossMove === 'charge') {
        const cxm = b.x + (b.bossChargeX ?? 0) * 0.42 - camX;
        const cym = b.y + (b.bossChargeY ?? 0) * 0.42 - camY;
        ctx.strokeStyle = `rgba(255,150,90,${(0.4 + pulse).toFixed(2)})`;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(cxm, cym);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,190,120,0.85)';
        ctx.fillRect(Math.round(cxm) - 4, Math.round(cym) - 4, 8, 8);
      }
    }
    // 像素改写屏障（玩家周围方格）
    if (session.player.barrierT > 0) {
      const sx = Math.round(session.player.x - camX);
      const sy = Math.round(session.player.y - camY);
      const blink = 0.5 + 0.35 * Math.sin(session.time * 12);
      ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(127,231,255,${(blink * 0.12).toFixed(2)})`;
      ctx.fillRect(sx - 14, sy - 42, 28, 42);
    }

    // 深度排序实体
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    for (const m of d.monsters) {
      if (m.dead) continue;
      list.push({
        y: m.y,
        draw: () => {
          if (!overlay || m.kind === 'goblin_king' || m.kind === 'eraser')
            drawMonsterSprite(ctx, session.assets.sprites, m, {
              width: session.viewW,
              height: session.viewH,
              time: session.time,
              camX,
              camY,
              night: 0.25,
            });
          if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - 38;
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'summon' ? '#ff9a6a' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
          }
        },
      });
    }
    list.push({
      y: session.player.y,
      draw: () => !overlay && session.drawHeroSprite(ctx, camX, camY),
    });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();
    session.renderSlash(ctx, camX, camY);
    session.renderLockOn(ctx, camX, camY);
    session.renderPickups(ctx, camX, camY);
    session.renderProjectiles(ctx, camX, camY, overlay);
    session.renderParticles(ctx, camX, camY);
    session.renderFloaters(ctx, camX, camY);
    session.panelTransform();
    if (session.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, session.glitchT) * 0.9, session.time);

    const boss = d.boss && !d.boss.dead && d.boss.bossActive ? d.boss : null;
    const hud: DungeonHudView = {
      hp: Math.ceil(session.player.hp),
      maxHp: session.player.maxHp,
      mp: Math.floor(session.player.mp),
      maxMp: session.player.maxMp,
      exp: session.player.exp,
      expNext: session.player.expNext,
      level: session.player.level,
      regionName: '腐朽地牢',
      roomName: d.data.roomAt(session.player.x, session.player.y),
      prompt:
        session.mode === 'play' && session.dungeonExitPrompt()
          ? session.input.touchMode
            ? '点击「交互」离开地牢'
            : '[E] 离开地牢'
          : null,
      showKeybar: session.mode === 'play' && !session.input.touchMode,
      keybarAlpha: Math.min(1, session.hintBarT / 0.5),
      boss: boss ? { name: '哥布林王', hp: boss.hp, maxHp: boss.maxHp, phase: boss.bossPhase ?? 1 } : null,
      touch: session.input.touchMode,
      skillSlots: session.skillSlots.slice(0, 3).map((id, i) => {
        const def = ACTIVE_SKILL_BY_ID[id];
        return {
          id,
          key: SKILL_SLOT_LABELS[i] ?? String(i + 1),
          name: def.name,
          short: def.short,
          icon: def.icon,
          mp: def.mp,
          cd: session.player.skillCd[id] ?? 0,
          cdMax: session.skillCooldown(id),
          locked: !session.activeSkillUnlocked(id),
          color: def.color,
        };
      }),
      weaponName: session.weaponDef()?.name ?? '未持武器',
      comboStage:
        session.player.attackT > 0
          ? session.player.attackStage
          : session.player.comboT > 0
            ? (session.player.comboNext + 2) % 3
            : -1,
      comboActive: session.player.attackT > 0 || session.player.comboT > 0,
    };
    session.hudTransform();
    drawDungeonHud(
      ctx,
      session.assets,
      hud,
      session.time,
      session.portrait ? session.screenH * 0.6 - session.hudTop : undefined,
    );
    UI.drawToasts(ctx, session.toasts, !!boss);
    session.panelTransform();
    if (session.mode === 'dialogue' && session.dialogue)
      UI.drawDialogue(ctx, session.assets, session.dialogue, session.time, session.input.touchMode);
    if (session.mode === 'panel')
      UI.drawInventoryPanel(ctx, session.assets, session.buildInventory(), session.time);
    if (session.mode === 'pause') session.renderPause(ctx);
    if (session.mode === 'help') UI.drawHelpOverlay(ctx, session.assets, session.input.touchMode);
    if (session.mode === 'dead') drawDungeonDeadOverlay(ctx, session.assets, session.deathT);
    if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
  }
  return { renderDungeon };
}
