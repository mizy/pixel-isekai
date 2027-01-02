import { drawText } from '../../ui';
import type { Presentation } from './presentation';
type Anchor = Readonly<{ id: string; x: number; y: number; name?: string; height?: number }>;
type View = Pick<Presentation, 'mode' | 'dialogue' | 'viewW' | 'viewH' | 'player' | 'speech'>;
type Box = { x: number; y: number; w: number; h: number };
export function bubbleLayout(
  x: number,
  y: number,
  text: string,
  width: number,
  height: number,
  used: readonly Box[],
) {
  if (x < 0 || x > width || y < 0 || y > height || !text) return;
  const count = Math.max(1, Math.min(13, Math.floor((width - 18) / 9)));
  const chars = Array.from(text);
  const lines = [chars.slice(0, count).join('')];
  if (chars.length > count) lines.push(chars.slice(count, count * 2).join(''));
  const w = Math.min(width - 4, Math.min(chars.length, count) * 9 + 9),
    h = lines.length * 10 + 6;
  let left = Math.max(2, Math.min(width - w - 2, Math.round(x - w / 2)));
  let top = Math.max(3, Math.round(y - h - 6));
  // Keep the lead glyph clear of the health panel and the minimap.
  if (top < 52 && left < 168) {
    if (x >= 154 && width >= w + 170) left = 168;
    else top = 52;
  }
  if (top < 110 && left + w > width - 108 && width > 300) left = Math.max(2, width - 108 - w);
  for (const box of [...used].sort((a, b) => b.y - a.y)) {
    if (left < box.x + box.w + 2 && left + w + 2 > box.x && top < box.y + box.h + 2 && top + h + 2 > box.y) {
      if (box.y - h - 3 >= 2) top = box.y - h - 3;
      else if (box.y + box.h + 3 + h < height) top = box.y + box.h + 3;
    }
  }
  return { x: left, y: top, w, h, lines };
}
export function paintSpeech(
  ctx: CanvasRenderingContext2D,
  s: View,
  camX: number,
  camY: number,
  actors: readonly Anchor[],
  ambient: View['speech'] = [],
) {
  const line = s.mode === 'dialogue' ? s.dialogue?.lines[s.dialogue.index] : undefined;
  const used: Box[] = [];
  function draw(n: Anchor, text: string, kind = 'talk') {
    const x = Math.round(n.x - camX),
      foot = n.y - camY;
    if (foot < 0 || foot > s.viewH + 32) return;
    const box = bubbleLayout(x, Math.max(0, foot - (n.height ?? 53)), text, s.viewW, s.viewH, used);
    if (!box) return;
    used.push(box);
    const { x: l, y, w, h, lines } = box;
    ctx.save();
    const color = kind === 'shout' ? '#ffdcad' : kind === 'thought' ? '#c8d5df' : '#e5e6df';
    ctx.globalAlpha *= kind === 'shout' ? 0.83 : kind === 'thought' ? 0.58 : 0.7;
    ctx.fillStyle = '#101b28';
    ctx.fillRect(l + 2, y, w - 4, 1);
    ctx.fillRect(l + 1, y + 1, w - 2, 1);
    ctx.fillRect(l, y + 2, w, h - 4);
    ctx.fillRect(l + 1, y + h - 2, w - 2, 1);
    ctx.fillRect(l + 2, y + h - 1, w - 4, 1);
    const tail = Math.max(l + 5, Math.min(l + w - 5, x));
    if (kind === 'thought') ctx.fillRect(tail - 1, y + h + 1, 2, 2);
    else for (let i = 0; i < 3; i++) ctx.fillRect(tail - 2 + i, y + h + i, 5 - i * 2, 1);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= kind === 'thought' ? 0.82 : 0.94;
    lines.forEach((t, i) => drawText(ctx, t, l + w / 2, y + 2 + i * 10, 9, color, 'center', 500, false));
    ctx.restore();
  }
  if (line && s.dialogue) {
    const speaker = line.speaker.trim();
    const target = line.actorId ?? speaker;
    const n =
      line.actorId === 'player' || (!line.actorId && ['你', '我', '画师', '主角'].includes(speaker))
        ? { id: 'player', x: s.player.x, y: s.player.y }
        : actors.find(
            (n) =>
              n.id === target || (!line.actorId && (n.name === speaker || n.name?.split('·').at(-1) === speaker)),
          );
    if (!n) return;
    const size = 2 * Math.max(1, Math.min(13, Math.floor((s.viewW - 18) / 9)));
    const count = Math.min(line.text.length, Math.floor(s.dialogue.charT * 36));
    const start = Math.floor(Math.max(0, count - 1) / size) * size;
    draw(n, line.text.slice(start, count));
  } else if (s.mode === 'play') {
    for (const a of ambient ?? []) {
      const n = actors.find((n) => n.id === a.actor);
      if (n) draw(n, a.text, a.kind);
    }
  }
}
