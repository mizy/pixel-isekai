// Building sprite composition for the environment art pipeline.
//
// Public entry:
//   createBuildingComposers({ createSprite, setPx, rect, darkenRect, pastePart,
//     paintTex, meanColor, shadeCol, clamp, hash2, hex })
//
// Inputs are palette-indexed building records, part images and texture maps.
// Outputs are freshly allocated sprite objects ({ sp, padTop, padBottom }).
// This module performs no I/O and owns no shared state.

export function createBuildingComposers({
  createSprite, setPx, rect, darkenRect, pastePart, paintTex,
  meanColor, shadeCol, clamp, hash2, hex,
}) {
  function composeHouseLike(name, r, parts, tex, variantIdx = 0) {
    const { w, h, padTop, padBottom } = r;
    const frontH = r.frontH ?? 24;
    const sp = createSprite(w, padTop + h + padBottom);
    const Y = (py) => padTop + py;
    const roofTex = tex[r.roof], wallTex = tex[r.wall], foundTex = tex[r.foundation] || tex.stonewall;
    const roofMean = meanColor(roofTex);
    const wallMean = meanColor(wallTex);
    // 地面阴影
    rect(sp, 5, Y(3), w - 6, h + padBottom - 4, [4, 6, 16], 68);

    // ---- 屋顶（梯形瓦片 + 屋脊/檐口/斜边）----
    const roofTop = 2, roofBot = h - frontH;
    const roofH = Math.max(6, roofBot - roofTop);
    const topInset = Math.round(w * 0.11);
    const halfAt = (y) => {
      const t = clamp((y - Y(roofTop)) / Math.max(1, roofH - 1), 0, 1);
      const inset = Math.round(topInset * (1 - t));
      return [inset + 2, w - inset - 2];
    };
    const offX = Math.round(hash2(variantIdx + 3, name.length) * 31);
    const offY = Math.round(hash2(variantIdx + 7, 5) * 31);
    paintTex(sp, roofTex, 0, Y(roofTop), w, Y(roofBot), {
      offX, offY,
      clip: (x, y) => {
        const [xl, xr] = halfAt(y);
        return x >= xl && x < xr && y >= Y(roofTop) && y < Y(roofBot);
      },
      shade: (x, y) => {
        const t = (y - Y(roofTop)) / Math.max(1, roofH - 1);
        const [xl, xr] = halfAt(y);
        const u = (x - xl) / Math.max(1, xr - xl);
        return 1.1 - 0.24 * t - 0.12 * u;
      },
    });
    // 斜边/屋脊/檐口
    for (let y = Y(roofTop); y < Y(roofBot); y++) {
      const [xl, xr] = halfAt(y);
      if (xl - 1 >= 0) setPx(sp, xl - 1, y, [11, 10, 20]);
      setPx(sp, xl, y, shadeCol(roofMean, 1.38));
      setPx(sp, xl + 1, y, shadeCol(roofMean, 1.18));
      setPx(sp, xr - 1, y, shadeCol(roofMean, 0.5));
      if (xr < w) setPx(sp, xr, y, [11, 10, 20]);
    }
    // 屋脊高光
    const [rtl, rtr] = halfAt(Y(roofTop));
    rect(sp, rtl - 1, Y(roofTop) - 1, rtr - rtl + 2, 1, [11, 10, 20]);
    rect(sp, rtl, Y(roofTop), rtr - rtl, 2, shadeCol(roofMean, 1.45));
    rect(sp, rtl + 1, Y(roofTop) + 2, rtr - rtl - 2, 1, shadeCol(roofMean, 1.15));
    // 檐口
    rect(sp, 2, Y(roofBot) - 4, w - 4, 1, shadeCol(roofMean, 0.82));
    rect(sp, 2, Y(roofBot) - 3, w - 4, 1, shadeCol(roofMean, 0.68));
    rect(sp, 2, Y(roofBot) - 2, w - 4, 1, shadeCol(roofMean, 0.55));
    rect(sp, 1, Y(roofBot) - 1, w - 2, 2, [11, 10, 20]);
    // 屋顶左上高光条
    rect(sp, topInset + 6, Y(roofTop) + 4, Math.round(w * 0.22), 2, shadeCol(roofMean, 1.55), 255);

    // ---- 正面墙 ----
    const wallTop = h - frontH;
    paintTex(sp, wallTex, 2, Y(wallTop), w - 2, Y(h), {
      offX: offX + 11, offY: offY + 5,
      clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(wallTop) && y < Y(h),
      shade: (x, y) => 1.0 - 0.2 * ((y - Y(wallTop)) / Math.max(1, frontH - 1)),
    });
    // 檐下阴影
    rect(sp, 2, Y(wallTop), w - 4, 2, [8, 8, 20], 255);
    darkenRect(sp, 2, Y(wallTop) + 2, w - 4, 2, 0.72);
    // 墙侧描边
    for (let y = Y(wallTop); y < Y(h); y++) {
      setPx(sp, 1, y, [11, 10, 20]);
      setPx(sp, w - 2, y, [11, 10, 20]);
    }
    // 木骨架 / 石墙角
    const beamCol = [58, 42, 28], beamHi = [98, 70, 44];
    if (r.wall === 'plaster') {
      rect(sp, 3, Y(wallTop), 3, frontH - 2, beamCol);
      rect(sp, 3, Y(wallTop), 1, frontH - 2, beamHi);
      rect(sp, w - 6, Y(wallTop), 3, frontH - 2, beamCol);
      rect(sp, w - 6, Y(wallTop), 1, frontH - 2, beamHi);
      rect(sp, 2, Y(wallTop) + 2, w - 4, 2, beamCol);
      rect(sp, 2, Y(wallTop) + 2, w - 4, 1, beamHi);
    } else {
      // 石墙角块
      for (let k = 0; k < 4; k++) {
        const qy = Y(wallTop) + 4 + k * 6;
        const off = k % 2 === 0 ? 3 : 7;
        rect(sp, off, qy, 8, 3, shadeCol(wallMean, 1.3));
        rect(sp, w - off - 8, qy, 8, 3, shadeCol(wallMean, 0.72));
      }
      rect(sp, 2, Y(wallTop) + 2, w - 4, 2, shadeCol(wallMean, 1.35));
    }
    // 石基
    const foundTop = h - 5;
    paintTex(sp, foundTex, 2, Y(foundTop), w - 2, Y(h), {
      offX: offX + 3, offY: offY + 13,
      clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(foundTop) && y < Y(h),
      shade: () => 0.82,
    });
    rect(sp, 2, Y(foundTop), w - 4, 1, shadeCol(meanColor(foundTex), 1.25));
    rect(sp, 2, Y(h) - 1, w - 4, 1, [11, 10, 20]);

    // ---- 门 ----
    const doorPart = parts[r.door];
    const doorW = doorPart.w, doorH = doorPart.h;
    const dx = Math.round(w / 2 - doorW / 2);
    const dy = Y(h - doorH - 1);
    rect(sp, dx - 3, dy - 3, doorW + 6, doorH + 6, [22, 16, 13]);
    rect(sp, dx - 2, dy - 2, doorW + 4, 2, r.decor === 'guild' ? [240, 199, 90] : shadeCol(roofMean, 0.9));
    if (doorPart) pastePart(sp, doorPart, dx, dy);
    rect(sp, dx - 4, Y(h) - 2, doorW + 8, 3, [138, 146, 174]);
    rect(sp, dx - 4, Y(h) - 2, doorW + 8, 1, [180, 188, 214]);

    // ---- 窗户 ----
    const winNames = r.windows || [];
    const sampleWin = parts.window_warm;
    const winW = sampleWin ? sampleWin.w : 15, winH = sampleWin ? sampleWin.h : 13;
    const windowXs = [];
    {
      const lS = 8, lE = dx - 9, rS = dx + doorW + 9, rE = w - 8;
      const canL = Math.max(0, Math.floor((lE - lS - winW) / (winW + 5)) + 1);
      const canR = Math.max(0, Math.floor((rE - rS - winW) / (winW + 5)) + 1);
      let n = winNames.length;
      let nl = Math.min(canL, Math.ceil(n / 2));
      let nr = Math.min(canR, n - nl);
      while (nl + nr < n && nl < canL) nl++;
      while (nl + nr < n && nr < canR) nr++;
      const place = (start, end, count, side) => {
        if (count <= 0 || end - start < winW) return;
        const span = end - start;
        for (let i = 0; i < count; i++) {
          const cx = start + Math.round((span - winW) * ((i + 0.5) / count));
          windowXs.push({ x: cx, side });
        }
      };
      // 注意：按从左到右的顺序分配窗型（左半先右半后）
      const tmp = [];
      const placeTmp = (start, end, count, side) => {
        if (count <= 0 || end - start < winW) return;
        const span = end - start;
        for (let i = 0; i < count; i++) {
          const cx = start + Math.round((span - winW) * ((i + 0.5) / count));
          tmp.push({ x: cx, side });
        }
      };
      placeTmp(lS, lE, nl, 'left');
      placeTmp(rS, rE, nr, 'right');
      windowXs.push(...tmp);
      void place;
    }
    const winY = Y(wallTop + (frontH >= 24 ? 3 : 1));
    const drawnWins = [];
    for (let i = 0; i < windowXs.length && i < winNames.length; i++) {
      const nameW = winNames[i];
      const part = parts[nameW] || parts.window_dark || parts.window_warm;
      if (!part) continue;
      const wx = Math.round(windowXs[i].x);
      rect(sp, wx - 2, winY - 2, winW + 4, winH + 4, [26, 20, 20]);
      rect(sp, wx - 2, winY - 2, winW + 4, 1, shadeCol(wallMean, 1.35));
      pastePart(sp, part, wx, winY);
      rect(sp, wx - 2, winY + winH + 1, winW + 4, 2, [58, 42, 28]);
      rect(sp, wx - 2, winY + winH + 1, winW + 4, 1, [122, 92, 58]);
      drawnWins.push({ x: wx, y: winY, name: nameW, w: winW, h: winH });
    }

    // ---- 烟囱 ----
    const chimney = parts.chimney;
    const chimneyLeft = variantIdx % 2 === 1;
    const chX = r.decor === 'house' ? (chimneyLeft ? 12 : w - 26) : w - 36;
    const chY = Y(2) - 6;
    if (chimney) {
      rect(sp, chX - 2, chY - 2, chimney.w + 4, chimney.h + 4, [11, 10, 20]);
      pastePart(sp, chimney, chX, chY);
      rect(sp, chX, chY - 2, chimney.w, 3, [122, 128, 156]);
      rect(sp, chX + 1, chY - 2, chimney.w - 2, 1, [176, 184, 216]);
    }
    // 烟
    const smoke = (sx, sy, big = false) => {
      rect(sp, sx, sy, big ? 6 : 4, 3, [200, 210, 230], 70);
      rect(sp, sx + 2, sy - 4, big ? 7 : 5, 4, [200, 210, 230], 46);
      rect(sp, sx + 5, sy - 8, 4, 3, [200, 210, 230], 36);
    };
    smoke(chX + 3, chY - 5, r.decor === 'smithy');
    if (r.decor === 'smithy') {
      rect(sp, chX + 2, chY - 3, 3, 2, [255, 154, 74]);
      rect(sp, chX + 7, chY - 2, 2, 2, [255, 210, 122]);
      for (let k = 0; k < 3; k++) rect(sp, chX + 6 + k * 3, chY - 12 - k * 2, 2, 2, [255, 176, 74], 160);
      // 炉火外溢
      rect(sp, 8, Y(h) - 10, 10, 6, [255, 140, 60], 70);
    }

    // ---- 屋顶/门面地标装饰 ----
    const roofMid = (frac) => Y(roofTop) + Math.round(roofH * frac) - Math.round(roofH * frac) % 1;
    if (r.decor === 'guild') {
      // 盾徽（蓝金）居中 + 两面蓝旗
      const sh = parts.shield;
      if (sh) {
        const sx = Math.round(w / 2 - sh.w / 2), sy = roofMid(0.3);
        rect(sp, sx - 2, sy - 2, sh.w + 4, sh.h + 4, [18, 16, 40]);
        rect(sp, sx - 2, sy - 2, sh.w + 4, 1, [240, 199, 90]);
        pastePart(sp, sh, sx, sy);
      }
      const bn = parts.banner;
      if (bn) {
        for (const bx of [14, w - 28]) {
          const by = Y(roofTop) + 12;
          rect(sp, bx - 2, by - 2, bn.w + 4, bn.h + 4, [16, 18, 40]);
          rect(sp, bx - 2, by - 2, bn.w + 4, 1, [240, 199, 90]);
          pastePart(sp, bn, bx, by);
        }
      }
      // 金色檐线
      rect(sp, 6, Y(roofBot) - 5, w - 12, 1, [240, 199, 90]);
    } else if (r.decor === 'smithy') {
      const sg = parts.sign_anvil;
      if (sg) {
        const sx = Math.round(w / 2 - sg.w / 2), sy = roofMid(0.3);
        rect(sp, sx - 2, sy - 2, sg.w + 4, sg.h + 4, [20, 14, 16]);
        rect(sp, sx - 2, sy - 2, sg.w + 4, 2, [86, 60, 40]);
        pastePart(sp, sg, sx, sy);
      }
    } else if (r.decor === 'tavern') {
      const sg = parts.sign_deer;
      if (sg) {
        const sx = Math.round(w / 2 - sg.w / 2), sy = roofMid(0.28);
        rect(sp, sx - 2, sy - 2, sg.w + 4, sg.h + 4, [26, 16, 12]);
        rect(sp, sx - 2, sy - 2, sg.w + 4, 2, [138, 90, 46]);
        pastePart(sp, sg, sx, sy);
      }
      const ln = parts.lantern;
      if (ln) {
        const tryLamp = (lx) => {
          if (lx < 3 || lx + ln.w > w - 3) return;
          const ly = dy - 3;
          rect(sp, lx - 3, ly - 2, ln.w + 6, ln.h + 4, [255, 196, 104], 52);
          pastePart(sp, ln, lx, ly);
        };
        tryLamp(dx + doorW + 5);
        tryLamp(dx - ln.w - 5);
      }
    } else if (r.decor === 'house') {
      const accent = hex(r.accent || '#8be88f');
      const firstWarm = drawnWins.find((w0) => w0.name === 'window_warm') || drawnWins[0];
      if (firstWarm) {
        rect(sp, firstWarm.x - 2, firstWarm.y + winH + 3, winW + 4, 3, [58, 42, 28]);
        for (let k = 0; k < 4; k++) rect(sp, firstWarm.x - 1 + k * 4, firstWarm.y + winH + 1, 2, 2, accent);
        rect(sp, firstWarm.x, firstWarm.y + winH + 3, winW, 1, accent);
      }
    }
    return { sp, padTop, padBottom };
  }

  function composeTower(parts, tex, r) {
    const w = 96, h = 128, padTop = r.padTop, padBottom = r.padBottom;
    const sp = createSprite(w, padTop + h + padBottom);
    const Y = (py) => padTop + py;
    const wallTex = tex.stonewall, roofTex = tex.roof_purple;
    const wallMean = meanColor(wallTex), roofMean = meanColor(roofTex);
    rect(sp, 6, Y(4), w - 8, h + padBottom - 6, [4, 6, 16], 70);

    // 基座
    paintTex(sp, wallTex, 2, Y(96), w - 2, Y(h), {
      offX: 5, offY: 3,
      clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(96) && y < Y(h),
      shade: (x, y) => 1.06 - 0.26 * ((y - Y(96)) / 32) - 0.1 * (x / w),
    });
    rect(sp, 2, Y(96), w - 4, 2, shadeCol(wallMean, 1.35));
    rect(sp, 2, Y(h) - 2, w - 4, 2, [11, 10, 20]);
    rect(sp, 0, Y(96), 2, h - 96, [11, 10, 20]);
    rect(sp, w - 2, Y(96), 2, h - 96, [11, 10, 20]);
    // 基座拱门
    rect(sp, 38, Y(104), 20, 24, [22, 18, 42]);
    rect(sp, 37, Y(102), 22, 2, shadeCol(wallMean, 1.3));
    rect(sp, 39, Y(101), 18, 2, shadeCol(wallMean, 1.1));
    // 基座符文装饰
    rect(sp, 12, Y(108), 8, 2, [127, 231, 255]);
    rect(sp, 76, Y(108), 8, 2, [127, 231, 255]);
    rect(sp, 14, Y(114), 3, 3, [240, 199, 90]);
    rect(sp, 79, Y(114), 3, 3, [240, 199, 90]);

    // 塔身（略渐收）
    const shaftTop = -44, shaftBottom = 104;
    const halfAt = (y) => {
      const t = clamp((y - Y(shaftTop)) / (Y(shaftBottom) - Y(shaftTop)), 0, 1);
      return 30 + 6 * t;
    };
    paintTex(sp, wallTex, 0, Y(shaftTop), w, Y(shaftBottom), {
      offX: 9, offY: 1,
      clip: (x, y) => {
        if (y < Y(shaftTop) || y >= Y(shaftBottom)) return false;
        const half = halfAt(y);
        return x >= Math.round(48 - half) && x < Math.round(48 + half);
      },
      shade: (x, y) => {
        const half = halfAt(y);
        const xl = 48 - half, u = (x - xl) / (2 * half);
        const t = (y - Y(shaftTop)) / (Y(shaftBottom) - Y(shaftTop));
        return 1.12 - 0.2 * t - 0.2 * u;
      },
    });
    for (let y = Y(shaftTop); y < Y(shaftBottom); y++) {
      const half = halfAt(y);
      const xl = Math.round(48 - half), xr = Math.round(48 + half);
      setPx(sp, xl - 1, y, [11, 10, 20]);
      setPx(sp, xl, y, shadeCol(wallMean, 1.4));
      setPx(sp, xr - 1, y, shadeCol(wallMean, 0.55));
      setPx(sp, xr, y, [11, 10, 20]);
    }
    // 塔身腰线
    for (const py of [-20, 6, 34, 70, 92]) {
      const half = Math.round(halfAt(Y(py)));
      rect(sp, 48 - half, Y(py), half * 2, 2, shadeCol(wallMean, 0.68));
      rect(sp, 48 - half, Y(py) - 1, half * 2, 1, shadeCol(wallMean, 1.28));
    }

    // 塔身窗（暖光 / 冷窗 + 青色符文点）
    const wins = [
      { py: -16, part: parts.window_dark, rune: true },
      { py: 20, part: parts.window_warm, rune: false },
      { py: 58, part: parts.window_warm, rune: true },
    ];
    for (const wn of wins) {
      const part = wn.part || parts.window_warm;
      if (!part) continue;
      const wx = 48 - Math.round(part.w / 2), wy = Y(wn.py);
      rect(sp, wx - 4, wy - 4, part.w + 8, part.h + 7, [24, 20, 46]);
      rect(sp, wx - 3, wy - 5, part.w + 6, 2, shadeCol(wallMean, 1.45));
      rect(sp, wx - 4, wy - 3, 2, part.h + 4, shadeCol(wallMean, 1.15));
      pastePart(sp, part, wx, wy);
      if (wn.rune) {
        rect(sp, wx + Math.floor(part.w / 2) - 1, wy + part.h + 2, 3, 2, [127, 231, 255]);
        rect(sp, wx - 2, wy + 2, 2, 2, [224, 253, 255]);
      }
    }

    // 锥形尖顶（紫瓦）
    const roofTop = -100, roofBase = -44;
    const roofH = Y(roofBase) - Y(roofTop);
    const rhalf = (y) => {
      const t = clamp((y - Y(roofTop)) / Math.max(1, roofH), 0, 1);
      return 4 + 36 * t;
    };
    paintTex(sp, roofTex, 0, Y(roofTop), w, Y(roofBase) + 2, {
      offX: 6, offY: 4,
      clip: (x, y) => {
        if (y < Y(roofTop) || y >= Y(roofBase)) return false;
        const hf = rhalf(y);
        return x >= Math.round(48 - hf) && x < Math.round(48 + hf);
      },
      shade: (x, y) => {
        const hf = rhalf(y);
        const xl = 48 - hf, u = (x - xl) / Math.max(1, 2 * hf);
        const t = (y - Y(roofTop)) / Math.max(1, roofH);
        let f = 1.14 - 0.26 * t - 0.16 * u;
        if ((y - Y(roofTop)) % 9 === 0) f *= 0.72;
        if ((y - Y(roofTop)) % 9 === 1) f *= 1.06;
        return f;
      },
    });
    for (let y = Y(roofTop); y < Y(roofBase); y++) {
      const hf = rhalf(y);
      const xl = Math.round(48 - hf), xr = Math.round(48 + hf);
      setPx(sp, xl - 1, y, [11, 10, 20]);
      setPx(sp, xl, y, shadeCol(roofMean, 1.55));
      setPx(sp, xr - 1, y, shadeCol(roofMean, 0.52));
      setPx(sp, xr, y, [11, 10, 20]);
    }
    // 檐口
    rect(sp, 6, Y(roofBase) - 1, w - 12, 4, glossRoof(roofMean, 1.32));
    rect(sp, 6, Y(roofBase) + 2, w - 12, 3, shadeCol(roofMean, 0.62));
    rect(sp, 4, Y(roofBase) + 5, w - 8, 2, [11, 10, 20]);
    // 金/青檐口钉
    for (const dxn of [14, 30, 48, 66, 82]) rect(sp, dxn - 1, Y(roofBase) + 1, 3, 2, [240, 199, 90]);
    // 尖顶水晶
    const crystal = parts.crystal;
    if (crystal) {
      const cx = 48 - Math.round(crystal.w / 2), cy = Y(-104);
      rect(sp, cx - 2, cy + 2, crystal.w + 4, crystal.h - 2, [12, 10, 30]);
      pastePart(sp, crystal, cx, cy);
      rect(sp, 48 - 1, Y(-104) + 2, 2, 3, [232, 253, 255]);
    }
    // 门
    const door = parts.door_wood;
    if (door) {
      const dx = Math.round(48 - door.w / 2);
      rect(sp, dx - 3, Y(h - door.h - 3), door.w + 6, door.h + 7, [18, 14, 34]);
      rect(sp, dx - 3, Y(h - door.h - 3), door.w + 6, 2, [240, 199, 90]);
      pastePart(sp, door, dx, Y(h - door.h - 1));
      rect(sp, dx - 5, Y(h) - 2, door.w + 10, 3, [122, 130, 156]);
      rect(sp, dx - 5, Y(h) - 2, door.w + 10, 1, [176, 184, 216]);
      // 门上符文宝石
      rect(sp, 46, Y(h - door.h - 9), 4, 4, [127, 231, 255]);
      rect(sp, 47, Y(h - door.h - 9), 2, 2, [232, 253, 255]);
    }
    return { sp, padTop, padBottom };
  }
  function glossRoof(c, f) { return shadeCol(c, f); }

  function composeDungeon(parts, tex, r) {
    const w = 112, h = 96, padTop = r.padTop, padBottom = r.padBottom;
    const sp = createSprite(w, padTop + h + padBottom);
    const Y = (py) => padTop + py;
    const wallTex = tex.stoneblocks, wallMean = meanColor(wallTex);
    rect(sp, 5, Y(6), w - 8, h + padBottom - 8, [4, 6, 16], 70);
    const cx = 56, cy = Y(52), rx = 49, ry = 44;
    paintTex(sp, wallTex, 4, Y(6), w - 4, Y(h), {
      offX: 17, offY: 9,
      clip: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1,
      shade: (x, y) => {
        const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2);
        const t = (y - Y(8)) / (h - 8);
        return 0.98 - 0.14 * d - 0.2 * t;
      },
    });
    // 岩棱/裂纹/高光
    for (let i = 0; i < 24; i++) {
      const ang = hash2(i * 3 + 1, 7) * Math.PI * 2;
      const rad = 0.35 + hash2(i, i * 5) * 0.6;
      const px = Math.round(cx + Math.cos(ang) * rx * rad);
      const py = Math.round(cy + Math.sin(ang) * ry * rad);
      const inside = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 0.9;
      if (!inside) continue;
      if (i % 3 === 0) {
        rect(sp, px, py, 5, 2, shadeCol(wallMean, 1.42));
        rect(sp, px + 3, py + 2, 2, 3, shadeCol(wallMean, 1.25));
      } else if (i % 3 === 1) {
        rect(sp, px, py, 2, 6, shadeCol(wallMean, 0.45));
        rect(sp, px + 2, py + 4, 3, 2, shadeCol(wallMean, 0.5));
      } else {
        rect(sp, px, py, 2, 2, [63, 98, 80]);
        rect(sp, px + 2, py + 1, 3, 2, [52, 82, 68]);
      }
    }
    // 苔斑
    for (const [mx, my, mw] of [[16, Y(40), 14], [w - 32, Y(24), 16], [24, Y(72), 12], [w - 40, Y(64), 10]]) {
      rect(sp, mx, my, mw, 3, [63, 98, 80]);
      rect(sp, mx + 3, my - 2, mw - 8, 2, [74, 112, 90]);
    }
    // 石拱（AI 部件）
    const arch = parts.dungeon_arch;
    rect(sp, 24, Y(24), 64, 70, [16, 14, 28]);
    rect(sp, 24, Y(24), 64, 2, shadeCol(wallMean, 1.3));
    if (arch) {
      pastePart(sp, arch, 28, Y(27));
      // 门前踏脚石
      rect(sp, 34, Y(93), 44, 4, [86, 91, 116]);
      rect(sp, 34, Y(93), 44, 1, [138, 146, 174]);
      rect(sp, 36, Y(97), 40, 1, [11, 10, 20]);
    }
    return { sp, padTop, padBottom };
  }

  return { composeHouseLike, composeTower, composeDungeon };
}
