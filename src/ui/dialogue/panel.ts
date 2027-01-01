import { paintFerryman } from '../components/ferryman';
import { paintCat } from '../components/cat';
import { paintActorPortrait, paintTalkingPortrait, paintChapter, drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { residentLook, CAST_CELL, drawHdPortrait, drawPortrait, portraitHdImage } from '../../assets';
import type { DialogueState } from '../../data';
import { COLOR } from '../../data';
import { drawInnerBox, drawPanel, drawText, textWidth, wrapText } from '../components/paint';

// ---------- 对话框（80×80 高清头像 + 12px 正文） ----------
export function drawDialogue(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  dlg: DialogueState,
  time: number,
  touch = false,
  playback: 'manual' | 'auto' = 'manual',
  wardrobe?: readonly (string | undefined)[],
): void {
  const line = dlg.lines[dlg.index];
  if (!line) return;
  const x = 8;
  const y = 174;
  const w = 464;
  const tall = touch && ctx.canvas?.height > ctx.canvas?.width * 1.35;
  const h = tall ? 140 : 90;
  drawPanel(ctx, a.panel, x, y, w, h);
  // 角色走统一图集，场景头像仍取原独立资源。
  const ax = x + 8;
  const ay = y + 8;
  drawInnerBox(ctx, ax - 3, ay - 3, 86, 86, 0.88);
  ctx.fillStyle = 'rgba(34,42,84,0.92)';
  ctx.fillRect(ax - 1, ay - 1, 82, 82);
  const glow = ctx.createLinearGradient(0, ay, 0, ay + 80);
  glow.addColorStop(0, 'rgba(127,231,255,0.22)');
  glow.addColorStop(1, 'rgba(26,28,51,0.05)');
  ctx.fillStyle = glow;
  ctx.fillRect(ax, ay, 80, 80);
  const speakers: Readonly<Record<string, string>> = {
    '守驿人·诺伊': 'south_keeper',
    '补网人·芮娜': 'river_netmender',
    '修桥人·榆川': 'creek_bridgekeeper',
    '装帧师·佑岚': 'portal_bookbinder',
    '农夫·赫克': 'farmer',
    '镇中儿童·小洛': 'town_child',
    '猎人·洛奎': 'forest_hunter',
    '遗迹调查员·伊芙琳': 'ruins_scholar',
    摆渡人: 'ferryman',
    '晒网人·缇雅': 'lake_watcher',
    '旅人·梵恩': 'traveler_forest',
    梵恩: 'traveler_forest',
    迷路旅人: 'traveler_forest',
    受助旅人: 'traveler_forest',
    '接待员·米拉': 'mira',
    '卫兵·罗兰': 'roland',
    '铁匠·格伦': 'geln',
    '学徒法师·露娜': 'luna',
    '觉醒者·艾拉': 'aila',
    米拉: 'mira',
    罗兰: 'roland',
    格伦: 'geln',
    露娜: 'luna',
    艾拉: 'aila',
  };
  const identity =
    speakers[line.speaker] ??
    (!['我', '主角', '你'].includes(line.speaker)
      ? undefined
      : line.portrait === 0
        ? 'hero'
        : line.portrait === 16
          ? 'hero-civil'
          : undefined);
  const expression = /[！!]/.test(line.text) ? 'surprise' : /[？?…]/.test(line.text) ? 'think' : 'speak';
  const cell = CAST_CELL[line.portrait];
  const actor = identity
    ? identity === 'hero' || identity === 'hero-civil'
      ? cell === 1
        ? 1
        : 0
      : residentLook(identity)?.cell
    : cell !== undefined && cell >= 2
      ? cell
      : undefined;
  const assembled =
    actor !== undefined &&
    line.speaker !== '窗台上的小满' &&
    paintActorPortrait(
      ctx,
      a.actors,
      actor,
      expression,
      line.text,
      dlg.charT,
      time,
      ax,
      ay,
      80,
      actor < 2 ? wardrobe : undefined,
    );
  if (!assembled) {
    const art = a.actors?.chapter;
    const anime = identity && art?.portrait(identity + '-dialogue');
    const expressive = anime || (identity && art?.portrait(identity + '-' + expression));
    const specific = expressive || (identity && art?.portrait(identity));
    const hd = specific || portraitHdImage(a, line.portrait);
    // HD 头肩半身像优先；缺图时使用角色绑定。
    if (line.speaker === '窗台上的小满') {
      ctx.save();
      ctx.translate(ax + 42, ay + 64);
      ctx.scale(4, 4);
      if (
        !paintChapter(
          ctx,
          a.actors,
          'xiaoman_cat',
          'down',
          expression === 'surprise' ? 'dialogue_surprised' : 'dialogue_happy',
          time,
          0,
          0,
          0.31,
        )
      )
        paintCat(ctx, 0, 0, time);
      ctx.restore();
    } else if (line.speaker === '摆渡人' && !specific) {
      ctx.save();
      ctx.translate(ax + 40, ay + 71);
      ctx.scale(2.4, 2.4);
      paintFerryman(ctx, 0, 0);
      ctx.restore();
    } else if (hd) {
      if (
        !identity ||
        !expressive ||
        !paintTalkingPortrait(
          ctx,
          hd,
          anime ? identity + '-dialogue' : identity,
          expression,
          line.text,
          dlg.charT,
          time,
          ax,
          ay,
          80,
        )
      )
        drawHdPortrait(ctx, hd, ax, ay, 80);
    } else {
      // 图集不可用时沿用同一角色的像素造型。
      ctx.imageSmoothingEnabled = false;
      if (cell !== undefined)
        drawActor(
          ctx,
          cell,
          ax + 40,
          ay + 75,
          { sheets: a.actors, dir: 'down', time, phase: 0, stride: 0, moving: false },
          2.25,
        );
      else drawPortrait(ctx, a.portraits, line.portrait % 16, ax + 12, ay + 12, 56);
    }
  }
  ctx.strokeStyle = COLOR.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax - 2.5, ay - 2.5, 84, 84);

  // 名牌（头像右侧上方，不遮挡头像）
  const nw = Math.max(78, textWidth(ctx, line.speaker, 12, 700) + 26);
  drawPanel(ctx, a.panel, x + 100, y - 10, nw, 24);
  drawText(ctx, line.speaker, x + 100 + nw / 2, y - 4, 12, COLOR.gold, 'center', 700);

  // 竖屏对白加大字号，长句按面板高度折行。
  const textX = x + 100;
  const maxW = w - 100 - 16;
  let fs = tall ? 18 : 12;
  let lh = tall ? 23 : 16;
  let wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  if (wrapped.length > (tall ? 5 : 4)) {
    fs = 11;
    lh = 14;
    wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  }
  const maxLines = Math.floor((h - 15) / lh);
  const shownLines = wrapped.slice(0, maxLines);
  const visible = line.text.slice(0, Math.floor(dlg.charT * 36));
  let ly = y + 20;
  let remaining = visible.length;
  for (const l of shownLines) {
    const show = l.slice(0, Math.max(0, remaining));
    remaining -= l.length;
    drawText(ctx, show, textX, ly, fs, COLOR.text, 'left', 600);
    ly += lh;
  }
  if (playback === 'auto') {
    drawText(ctx, '自动播放', x + w - 12, y + 7, 10, COLOR.textDim, 'right', 500);
    return;
  }
  // 继续指示
  const done = visible.length >= line.text.length;
  if (done && Math.floor(time * 3) % 2 === 0) {
    drawText(ctx, '▼', x + w - 18, y + h - 20, 12, COLOR.gold, 'center', 700);
  }
  drawText(
    ctx,
    touch ? '点击屏幕继续' : 'E / 空格 继续 · Esc 补全本句',
    x + w - 12,
    y + 7,
    10,
    COLOR.textDim,
    'right',
    500,
  );
}

/** 键盘推进优先，只有没有推进键时才向输入层取点击。 */
export function dialogueIntent(pressed: (key: string) => boolean, clicked: () => boolean) {
  if (pressed('e') || pressed('space') || pressed('enter') || clicked()) return 'next';
  return pressed('escape') ? 'complete' : 'wait';
}
