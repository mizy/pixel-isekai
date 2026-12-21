// 《像素尽头》（Pixel's End）入口 — 原生 Canvas 2D，逻辑分辨率 480×270
import { loadAssets } from './assets';
import { H, W } from './config';
import { Game } from './game';
import { Input } from './input';
import { mountTouchControls, type TouchButtonId } from './touch';

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
canvas.id = 'game-canvas';
app.appendChild(canvas);

const ctx = canvas.getContext('2d')!;
ctx.imageSmoothingEnabled = false;

const input = new Input();
input.attach(canvas, W, H);

// 触屏设备（手机/平板）：启用虚拟摇杆与按键，画布允许非整数缩放以铺满屏幕
const isTouchDevice =
  window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
input.touchMode = isTouchDevice;

function fitCanvas(): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vh > vw;
  document.body.classList.toggle('portrait', portrait);
  let availW = vw;
  let availH = vh;
  if (isTouchDevice) {
    if (portrait) {
      // 竖屏：底部留出摇杆/按键区，画布居中在上方
      availH = Math.max(160, vh - 200);
    } else {
      availW = vw - 8;
      availH = vh - 8;
    }
  }
  const raw = Math.min(availW / W, availH / H);
  const scale = isTouchDevice ? raw : Math.max(1, Math.floor(raw));
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
window.addEventListener('orientationchange', () => window.setTimeout(fitCanvas, 120));
fitCanvas();

const heldTouchKeys = new Map<TouchButtonId, string[]>();
if (isTouchDevice) {
  document.body.classList.add('touch');
  document.addEventListener('contextmenu', (ev) => ev.preventDefault());
  const controls = mountTouchControls({
    onDown: (id) => {
      const keys = game?.touchKeys(id) ?? [];
      heldTouchKeys.set(id, keys);
      if (keys.length) input.pressVirtual(...keys);
    },
    onUp: (id) => {
      const keys = heldTouchKeys.get(id) ?? [];
      if (keys.length) input.releaseVirtual(...keys);
    },
    onAxis: (x, y) => input.setAxis(x, y),
  });
  document.body.appendChild(controls);
}

let game: Game | null = null;
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

// 切后台 / 关闭页面时立即自动存档（离线期间不结算夜潮，也不会受到惩罚）
window.addEventListener('pagehide', () => game?.saveNow());
window.addEventListener('beforeunload', () => game?.saveNow());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') game?.saveNow();
});

function frame(now: number): void {
  if (!game) return;
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += elapsed;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    game.update(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps >= 5) acc = 0;
  game.render();
  requestAnimationFrame(frame);
}

loadAssets()
  .then((assets) => {
    game = new Game(assets, ctx);
    game.attachInput(input);
    (window as unknown as { __pixelIsekai?: unknown }).__pixelIsekai = {
      game,
      assets,
      world: game.world,
    };
    // 首次用户手势解锁 WebAudio（浏览器自动播放策略）
    window.addEventListener('keydown', () => game?.unlockAudio());
    window.addEventListener('pointerdown', () => game?.unlockAudio());
    document.body.dataset.ready = '1';
    requestAnimationFrame(frame);
  })
  .catch((err: unknown) => {
    console.error(err);
    ctx.fillStyle = '#0b0c18';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f0c75a';
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('素材加载失败，请刷新重试', W / 2, H / 2 - 8);
    ctx.fillStyle = '#a9b0cc';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(String(err), W / 2, H / 2 + 12);
  });
