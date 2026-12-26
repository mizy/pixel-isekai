import { PLACES, STABILITY_MAX, STRONGHOLDS, TILE, strongholdAnchorPos } from '../../data';
import { ST } from '../../story';
import * as UI from '../../ui';
import { Landmark } from './rules';
import type { PlayState } from './state';

export function createSettlementPainting(
  session: Pick<
    PlayState,
    | 'player'
    | 'viewW'
    | 'viewH'
    | 'strongholds'
    | 'tide'
    | 'drawFerry'
    | 'time'
    | 'npcs'
    | 'monsters'
    | 'fxCanvas'
    | 'assets'
    | 'reviveFxT'
    | 'thought'
    | 'flags'
    | 'landmarks'
    | 'quest'
    | 'side'
    | 'nightFactor'
    | 'lowDetail'
    | 'interactables'
  >,
) {
  // ---------- 主世界渲染辅助 ----------
  /** 据点墨锚（未落墨：灰紫；已落墨：墨蓝发光；加固：金环；夜潮：红圈警示） */
  function renderStrongholdAnchors(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = session.player;
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const sx = Math.round(pos.x - camX);
      const sy = Math.round(pos.y - camY);
      if (sx < -44 || sy < -70 || sx > session.viewW + 44 || sy > session.viewH + 70) continue;
      const st = session.strongholds[def.id]!;
      const cap = st.captured;
      const lv2 = st.anchorLevel >= 2;
      const activeTide = session.tide.active && session.tide.strongholdId === def.id;
      if (def.id === 'pond') session.drawFerry(ctx, sx, sy);
      ctx.fillStyle = 'rgba(4,6,16,0.4)';
      ctx.fillRect(sx - 14, sy + 1, 28, 6);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(sx - 13, sy - 4, 26, 8);
      ctx.fillStyle = '#5c567e';
      ctx.fillRect(sx - 11, sy - 8, 22, 6);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(sx - 11, sy - 8, 22, 2);
      ctx.fillStyle = cap ? 'rgba(127,231,255,0.85)' : 'rgba(150,130,190,0.45)';
      ctx.fillRect(sx - 9, sy - 2, 4, 2);
      ctx.fillRect(sx + 5, sy - 2, 4, 2);
      ctx.fillRect(sx - 2, sy - 6, 4, 2);
      ctx.fillStyle = cap ? '#3b4a8c' : '#4a4568';
      ctx.fillRect(sx - 5, sy - 26, 10, 18);
      ctx.fillStyle = cap ? '#7fa0e8' : '#6a6490';
      ctx.fillRect(sx - 5, sy - 26, 3, 18);
      const bob = Math.round(Math.sin(session.time * 2.4 + def.tx) * 1.6);
      const oy = sy - 36 + bob;
      if (cap) {
        const pulse = 0.65 + 0.35 * Math.sin(session.time * 3 + def.tx);
        ctx.fillStyle = `rgba(127,231,255,${(0.2 * pulse).toFixed(2)})`;
        ctx.fillRect(sx - 14, oy - 10, 28, 26);
        ctx.fillStyle = '#1b1f4a';
        ctx.fillRect(sx - 4, oy - 6, 8, 4);
        ctx.fillRect(sx - 6, oy - 2, 12, 8);
        ctx.fillRect(sx - 4, oy + 6, 8, 4);
        ctx.fillRect(sx - 2, oy + 10, 4, 2);
        ctx.fillStyle = '#4a58c8';
        ctx.fillRect(sx - 4, oy - 2, 5, 4);
        ctx.fillStyle = '#9be6ff';
        ctx.fillRect(sx - 3, oy - 2, 3, 2);
        ctx.fillRect(sx - 1, oy - 4, 2, 2);
        ctx.fillStyle = '#e8fdff';
        ctx.fillRect(sx - 3, oy - 2, 1, 1);
        for (let i = 0; i < 3; i++) {
          const ph = (session.time * 0.5 + i * 0.33 + def.tz * 0.1) % 1;
          ctx.fillStyle = `rgba(255,236,160,${(0.8 * (1 - ph)).toFixed(2)})`;
          ctx.fillRect(
            sx - 10 + i * 9 + Math.round(Math.sin(session.time * 2 + i) * 3),
            oy - 10 - Math.round(ph * 16),
            2,
            2,
          );
        }
      } else {
        ctx.fillStyle = 'rgba(10,11,26,0.8)';
        ctx.fillRect(sx - 5, oy - 5, 10, 4);
        ctx.fillRect(sx - 6, oy - 1, 12, 7);
        ctx.fillRect(sx - 3, oy + 6, 6, 3);
        ctx.fillStyle = '#6a6490';
        ctx.fillRect(sx - 3, oy, 4, 3);
        ctx.fillStyle = 'rgba(255,122,217,0.55)';
        ctx.fillRect(sx + 2, oy + 2, 2, 2);
      }
      if (cap && lv2) {
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(sx - 12, sy - 26, 3, 18);
        ctx.fillRect(sx + 9, sy - 26, 3, 18);
        ctx.fillRect(sx - 12, sy - 28, 24, 3);
        ctx.fillStyle = '#fff2b0';
        ctx.fillRect(sx - 12, sy - 28, 8, 1);
      }
      if (activeTide) {
        const rp = 0.5 + 0.5 * Math.sin(session.time * 7);
        ctx.strokeStyle = `rgba(255,90,110,${(0.55 + 0.4 * rp).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 2, 26 + rp * 6, 14 + rp * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        UI.drawText(ctx, '!', sx, sy - 58, 14, '#ff8a8a', 'center', 800);
      }
      if (
        !activeTide &&
        Math.hypot(p.x - pos.x, p.y - pos.y) < 78 &&
        !session.npcs.some((n) => Math.abs(n.x - pos.x) < 70 && Math.abs(n.y - pos.y + 40) < 24) &&
        !session.monsters.some(
          (m) => !m.dead && Math.abs(m.x - pos.x) < 70 && Math.abs(m.y - pos.y + 40) < 22,
        )
      ) {
        const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
        const label = cap ? `稳定 ${st.stability}/${maxStab}${lv2 ? ' · 加固' : ''}` : `${def.name} · 未落墨`;
        UI.drawText(ctx, label, sx, sy - 60, 10, cap ? '#dff6ff' : '#ffe0b0', 'center', 700);
      }
    }
  }

  /** 魔物 17 秒重生的「一格一格拼合」动画 */
  function renderRespawnFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const m of session.monsters) {
      if (!m.dead || m.respawnT === Infinity || m.respawnT > 1.15 || m.respawnT <= 0) continue;
      if (m.kind !== 'slime' && m.kind !== 'goblin') continue;
      const sx = Math.round(m.homeX - camX);
      const sy = Math.round(m.homeY - camY);
      if (sx < -30 || sy < -50 || sx > session.viewW + 30 || sy > session.viewH + 50) continue;
      const p = Math.max(0, Math.min(1, 1 - m.respawnT / 1.15));
      if (!session.fxCanvas) {
        session.fxCanvas = document.createElement('canvas');
        session.fxCanvas.width = 24;
        session.fxCanvas.height = 32;
      }
      const fctx = session.fxCanvas.getContext('2d')!;
      fctx.clearRect(0, 0, 24, 32);
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(session.assets.sprites[m.kind], 4 * 24, 0, 24, 32, 0, 0, 24, 32);
      const dx = sx - 12;
      const dy = sy - 28;
      const seed = Math.abs(Math.floor(m.homeX + m.homeY)) % 23;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 6; c++) {
          const order = ((c * 7 + r * 13 + seed) % 23) / 23;
          if (order <= p) ctx.drawImage(session.fxCanvas, c * 4, r * 4, 4, 4, dx + c * 4, dy + r * 4, 4, 4);
        }
      }
      ctx.fillStyle = `rgba(181,140,255,${(0.45 + 0.4 * Math.sin(session.time * 14)).toFixed(2)})`;
      ctx.fillRect(sx + ((Math.floor(session.time * 16) % 20) - 10), sy - 16, 2, 2);
      ctx.fillRect(sx - ((Math.floor(session.time * 11) % 16) - 8), sy - 24, 2, 2);
    }
  }

  function renderReviveFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const sx = Math.round(session.player.x - camX);
    const sy = Math.round(session.player.y - camY);
    const prog = Math.min(1, 1 - session.reviveFxT / 1.3);
    for (let i = 0; i < 46; i++) {
      const order = ((i * 37) % 46) / 46;
      if (order > prog) continue;
      const col = i % 7;
      const row = Math.floor(i / 7);
      const px = sx - 14 + col * 4 + Math.round(((i * 13) % 5) - 2) * (1 - prog);
      const py = sy - 44 + row * 6 + Math.round(((i * 7) % 5) - 2) * (1 - prog);
      ctx.fillStyle = i % 3 === 0 ? '#7fe7ff' : i % 3 === 1 ? '#dff6ff' : '#b9d4ff';
      ctx.fillRect(px, py, 3, 3);
    }
  }

  function renderThought(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const th = session.thought;
    if (!th) return;
    const sx = Math.round(session.player.x - camX);
    const sy = Math.round(session.player.y - camY - 64);
    const tw = Math.min(320, session.viewW - 16, UI.textWidth(ctx, th.text, 10, 700) + 24);
    const x = Math.max(8, Math.min(session.viewW - tw - 8, Math.round(sx - tw / 2)));
    const y = Math.max(114, sy);
    const a = Math.min(1, th.t / 0.4);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(x, y, tw, 22);
    ctx.fillStyle = 'rgba(192,214,255,0.8)';
    ctx.fillRect(x, y, tw, 1);
    ctx.fillRect(x, y + 21, tw, 1);
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(sx - 2, y + 22, 5, 4);
    UI.drawText(ctx, th.text, x + tw / 2, y + 6, 10, '#e6f5ff', 'center', 700, false);
    ctx.globalAlpha = 1;
  }

  /** 第一页定稿后：喷泉旁浮起金色光点（世界不再重置的兆头） */
  function renderFinaleOmen(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    if (!session.flags.firstPageFinalized) return;
    const fx = PLACES.fountain.tx * TILE + 8 - camX;
    const fy = PLACES.fountain.tz * TILE + 8 - camY;
    if (fx < -50 || fy < -50 || fx > session.viewW + 50 || fy > session.viewH + 50) return;
    const pulse = 0.6 + 0.4 * Math.sin(session.time * 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(fx, fy - 12, 2, fx, fy - 12, 64);
    g.addColorStop(0, `rgba(255,220,130,${(0.2 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 64, fy - 76, 128, 128);
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const ph = (session.time * 0.4 + i * 0.125) % 1;
      ctx.fillStyle = `rgba(255,232,154,${(0.85 * (1 - ph)).toFixed(2)})`;
      ctx.fillRect(
        fx - 26 + i * 7 + Math.round(Math.sin(session.time * 2 + i) * 4),
        fy - 24 - Math.round(ph * 30),
        2,
        2,
      );
    }
  }

  /** H1：靠近关键地点时在场景中显示名称浮层（最靠近玩家的一个） */
  function renderLandmarks(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = session.player;
    let best: Landmark | null = null;
    let bestD = Infinity;
    for (const lm of session.landmarks) {
      const d = Math.hypot(lm.x - p.x, lm.y - p.y);
      if (d < lm.r && d < bestD) {
        best = lm;
        bestD = d;
      }
    }
    if (!best) return;
    if (
      STRONGHOLDS.some((def) => {
        const pos = strongholdAnchorPos(def);
        return Math.hypot(pos.x - p.x, pos.y - p.y) < 78;
      })
    )
      return;
    if (best.name.startsWith('世界边缘') && session.quest.stage === ST.AILA) return;
    const sx = Math.round(best.x - camX);
    const sy = Math.round(
      best.y - camY - (best.name === '冒险者公会' ? 108 : 54) + Math.sin(session.time * 2.5) * 1.5,
    );
    if (sx < -80 || sx > session.viewW + 80 || sy < 60 || sy > session.viewH - 50) return;
    const tw = UI.textWidth(ctx, best.name, 10, 700) + 16;
    const lx = Math.round(sx - tw / 2);
    ctx.fillStyle = 'rgba(10,11,26,0.86)';
    ctx.fillRect(lx, sy, tw, 17);
    ctx.fillStyle = 'rgba(240,199,90,0.75)';
    ctx.fillRect(lx, sy, tw, 1);
    ctx.fillRect(lx, sy + 16, tw, 1);
    UI.drawText(ctx, best.name, sx, sy + 3, 10, '#fff2c0', 'center', 700, false);
  }

  function drawFerry(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (session.side !== 'lit' && session.side !== 'engraved') return;
    const light = session.side === 'lit';
    const post = (dx: number, dy: number) => {
      const u = x + dx,
        v = y + dy;
      ctx.fillStyle = '#322536';
      ctx.fillRect(u - 5, v - 2, 10, 4);
      ctx.fillRect(u - 2, v - 26, 4, 26);
      ctx.fillStyle = '#a96a43';
      ctx.fillRect(u - 1, v - 24, 2, 23);
      ctx.fillStyle = '#51283c';
      ctx.fillRect(u - 5, v - 26, 10, 11);
      ctx.fillRect(u - 7, v - 27, 14, 2);
      ctx.fillRect(u - 4, v - 29, 8, 2);
      ctx.fillStyle = '#f0783a';
      ctx.fillRect(u - 4, v - 24, 8, 7);
      ctx.fillStyle = '#ffef92';
      ctx.fillRect(u - 2, v - 23, 4, 5);
      ctx.fillRect(u - 5, v - 27, 9, 1);
      ctx.fillStyle = '#dc5141';
      ctx.fillRect(u + 2, v - 15, 1, 6);
      ctx.fillRect(u + 3, v - 12, 1, 5);
    };
    if (light) {
      post(-34, -12);
      post(34, -12);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#ffd064' : '#dd8639';
        ctx.fillRect(x + (i - 2) * 12 - 2, y - 20 + Math.abs(2 - i) * 2, 4, 2);
      }
    } else {
      const u = x + 34,
        v = y - 12;
      ctx.fillStyle = '#22283a';
      ctx.fillRect(u - 13, v - 4, 26, 6);
      ctx.fillRect(u - 10, v - 32, 20, 30);
      ctx.fillRect(u - 7, v - 35, 14, 3);
      ctx.fillStyle = '#79859c';
      ctx.fillRect(u - 8, v - 30, 16, 26);
      ctx.fillStyle = '#3d4967';
      ctx.fillRect(u - 6, v - 29, 12, 24);
      ctx.fillStyle = '#c0ebf9';
      ctx.fillRect(u - 8, v - 32, 15, 2);
      UI.drawText(ctx, '小', u, v - 28, 10, '#fff1b5', 'center');
      UI.drawText(ctx, '芦', u, v - 17, 10, '#fff1b5', 'center');
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#c89eea' : '#fffadd';
        ctx.fillRect(u - 15 + 5 * i, v - 3 - (i % 3), 3, 2);
      }
    }
  }

  function anchorLights(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const night = session.nightFactor();
    const pulse = session.lowDetail ? 1 : 1 + 0.1 * Math.sin(session.time * 3);
    const glow = (x: number, y: number, r: number, rgb: string, strength: number) => {
      if (x < -r || y < -r || x > session.viewW + r || y > session.viewH + r) return;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${strength * pulse})`);
      g.addColorStop(0.5, `rgba(${rgb},${strength * 0.34})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const def of STRONGHOLDS) {
      const st = session.strongholds[def.id];
      const pos = strongholdAnchorPos(def);
      const x = Math.round(pos.x - camX),
        y = Math.round(pos.y - camY);
      const underAttack = session.tide.active && def.id === session.tide.strongholdId;
      const hue = underAttack ? '255,46,76' : st.captured ? '64,182,255' : '142,83,188';
      glow(x, y - 28, st.captured ? 58 : 34, hue, (0.12 + night * 0.23) * (st.captured ? 1 : 0.62));
      if (def.id !== 'pond') continue;
      if (session.side === 'lit') {
        for (const dx of [-34, 34]) glow(x + dx, y - 33, 50, '255,150,43', 0.2 + night * 0.6);
      }
      if (session.side === 'engraved') glow(x + 34, y - 29, 32, '134,133,248', 0.11 + night * 0.32);
      if (session.side === 'shore') {
        const u = x,
          v = y - 36 + Math.round(Math.sin(session.time * 3) * 2);
        glow(u, v, 18, '255,202,88', 0.56);
        ctx.fillStyle = '#ffd362';
        ctx.fillRect(u - 4, v, 9, 1);
        ctx.fillRect(u, v - 4, 1, 9);
      }
    }
  }

  function renderHerbMarkers(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const it of session.interactables) {
      if (it.kind !== 'herb' || !it.herbActive) continue;
      const sx = Math.round(it.x - camX);
      const sy = Math.round(it.y - camY);
      if (sx < -20 || sy < -20 || sx > session.viewW + 20 || sy > session.viewH + 20) continue;
      const pulse = 0.6 + 0.4 * Math.sin(session.time * 3 + it.x);
      ctx.fillStyle = `rgba(180,255,220,${pulse.toFixed(2)})`;
      ctx.fillRect(sx - 1, sy - 10, 2, 2);
      ctx.fillRect(sx - 4, sy - 6, 2, 2);
      ctx.fillStyle = `rgba(127,231,255,${(pulse * 0.8).toFixed(2)})`;
      ctx.fillRect(sx + 3, sy - 7, 2, 2);
    }
  }
  return {
    renderStrongholdAnchors,
    renderRespawnFx,
    renderReviveFx,
    renderThought,
    renderFinaleOmen,
    renderLandmarks,
    drawFerry,
    anchorLights,
    renderHerbMarkers,
  };
}
