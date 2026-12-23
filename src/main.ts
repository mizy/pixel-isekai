// 《像素尽头》（Pixel's End）入口 — 原生 Canvas 2D，逻辑分辨率 480×270
// 渲染升级：canvas backing 按「CSS 显示尺寸 × devicePixelRatio」动态设置（上限 6× / 2880×1620），
// ctx.setTransform(scale,…) 后所有玩法/UI 仍用 480×270 逻辑坐标绘制，文字在最终物理像素上原生栅格化。
import { loadAssets } from './assets';
import { H, W } from './config';
import { Game } from './game';
import { Input } from './input';
import { mountTouchControls, type TouchButtonId, type TouchControlHandle } from './touch';

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.id = 'game-canvas';
app.appendChild(canvas);

const ctx = canvas.getContext('2d')!;
document.body.dataset.gameMode = 'title';

const input = new Input();
input.attach(canvas, W, H);

// 触屏设备（手机/平板）：启用虚拟摇杆与按键，画布允许非整数缩放以铺满屏幕
const isTouchDevice =
  window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
input.touchMode = isTouchDevice;

const MAX_RENDER_SCALE = 6; // ≤ 2880×1620 backing，防止爆内存
let currentScale = 3;
let game: Game | null = null;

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
  const cssScale = isTouchDevice ? raw : Math.max(1, Math.floor(raw));
  const cssW = Math.max(1, Math.floor(W * cssScale));
  const cssH = Math.max(1, Math.floor(H * cssScale));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  // 物理像素 backing：CSS 尺寸 × DPR；上限 6× / 2880 宽
  const dpr = window.devicePixelRatio || 1;
  const physW = cssW * dpr;
  const physH = cssH * dpr;
  const scale = Math.max(0.5, Math.min(MAX_RENDER_SCALE, physW / W, physH / H));
  const bw = Math.max(W, Math.round(W * scale));
  const bh = Math.max(H, Math.round(H * scale));
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  currentScale = bw / W;
  ctx.setTransform(currentScale, 0, 0, bh / H, 0, 0);
  ctx.imageSmoothingEnabled = false;
  game?.setRenderScale(currentScale);
  if (game) game.render();
}
window.addEventListener('resize', fitCanvas);
window.addEventListener('orientationchange', () => window.setTimeout(fitCanvas, 120));
fitCanvas();

const heldTouchKeys = new Map<TouchButtonId, string[]>();
let touchControls: TouchControlHandle | null = null;
if (isTouchDevice) {
  document.body.classList.add('touch');
  document.addEventListener('contextmenu', (ev) => ev.preventDefault());
  touchControls = mountTouchControls({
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
  document.body.appendChild(touchControls.root);
}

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
  // 供 CSS 判断是否隐藏会遮挡弹窗的触屏摇杆/按键（play / pause / title 保留）
  if (document.body.dataset.gameMode !== game.mode) document.body.dataset.gameMode = game.mode;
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
  if (touchControls) touchControls.update(game.touchHudState());
  game.render();
  requestAnimationFrame(frame);
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((error) => console.warn("[pwa] service worker registration failed", error));
  });
}

registerServiceWorker();

loadAssets()
  .then((assets) => {
    game = new Game(assets, ctx);
    game.setRenderScale(currentScale);
    game.attachInput(input);
    (window as unknown as { __pixelIsekai?: unknown }).__pixelIsekai = {
      game,
      assets,
      world: game.world,
    };
    // 首次用户手势解锁 WebAudio（浏览器自动播放策略）
    window.addEventListener('keydown', () => game?.unlockAudio());
    window.addEventListener('pointerdown', () => game?.unlockAudio());
    fitCanvas();
    document.body.dataset.gameMode = game.mode;
    document.body.dataset.ready = '1';
    requestAnimationFrame(frame);
  })
  .catch((err: unknown) => {
    console.error(err);
    ctx.setTransform(currentScale, 0, 0, currentScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0b0c18';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f0c75a';
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('素材加载失败，请刷新重试', W / 2, H / 2 - 8);
    ctx.fillStyle = '#c6cce8';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(String(err), W / 2, H / 2 + 12);
  });
