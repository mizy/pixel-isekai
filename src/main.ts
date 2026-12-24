import './style.css';
// 《像素尽头》（Pixel's End）入口 — 原生 Canvas 2D，逻辑分辨率 480×270
// 渲染升级：canvas backing 按「CSS 显示尺寸 × devicePixelRatio」动态设置（上限 6× / 2880×1620），
// ctx.setTransform(scale,…) 后所有玩法/UI 仍用 480×270 逻辑坐标绘制，文字在最终物理像素上原生栅格化。
import { loadAssets } from './assets';
import { H, W } from './config';
import { Game } from './game';
import { Input } from './input';
import { mountTouchControls, type TouchButtonId, type TouchControlHandle } from './touch';

const status = document.getElementById('status')!;
const retry = document.getElementById('retry')!;
const menu = document.getElementById('menu')!;
const actions = document.getElementById('actions')!;
const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.id = 'game-canvas';
const zone = document.getElementById('zone')!;
const journal = document.getElementById('journal')!;
app.insertBefore(canvas, journal);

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
  const tall = portrait && isTouchDevice;
  const margin = isTouchDevice && !tall ? 8 : 0;
  const raw = Math.min((vw-margin)/W, (vh-margin)/H);
  const cssScale = isTouchDevice || raw < 1 ? raw : Math.floor(raw);
  const cssW = tall ? vw : Math.max(1,Math.floor(W*cssScale));
  const cssH = tall ? vh : Math.max(1,Math.floor(H*cssScale));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(MAX_RENDER_SCALE, Math.max(1,cssW*dpr/W), tall ? 2880*cssW/(cssH*W) : MAX_RENDER_SCALE);
  const bw = Math.round(W*scale);
  const bh = Math.round(tall ? bw*cssH/cssW : H*scale);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  currentScale = bw / W;
  ctx.setTransform(currentScale, 0, 0, currentScale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const top = tall ? parseFloat(getComputedStyle(zone).top) + 40 : 0;
  game?.setRenderScale(currentScale, tall, top * W / cssW);
  if (game) game.render();
}
const fullscreen = document.createElement('button');
fullscreen.id = 'fullscreen';
fullscreen.textContent = '全屏';
if (document.fullscreenEnabled && isTouchDevice) {
  document.body.appendChild(fullscreen);
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { fullscreen.hidden = true; }
  };
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
    fitCanvas();
  });
}
window.addEventListener('resize', fitCanvas);
window.visualViewport?.addEventListener('resize', fitCanvas);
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

// 大触点只负责转发输入，继续沿用游戏内的存档确认和剧情状态机。
function shortcut(parent: HTMLElement, label: string, key: string, select?: () => void): void {
  const button = document.createElement('button');
  button.textContent = label;
  button.onclick = () => {
    select?.();
    input.pressVirtual(key);
    input.releaseVirtual(key);
  };
  parent.appendChild(button);
}

function syncMode(current: Game): void {
  document.body.dataset.gameMode = current.mode;
  lastJournal = -Infinity;
  menu.replaceChildren();
  actions.replaceChildren();
  if (!isTouchDevice) return;
  const action = (label: string, key: string) => shortcut(actions, label, key);
  switch (current.mode) {
    case 'title':
      current.titleView().items.forEach(({ label }, i) =>
        shortcut(menu, label, 'enter', () => { current.titleSel = i; }));
      break;
    case 'slots':
      action('返回', 'escape');
      action('上一个', 'arrowup');
      action('下一个', 'arrowdown');
      action('确认', 'enter');
      break;
    case 'prologue':
      action('跳过序章', 's');
      action('切换物件', 'd');
      action('互动 / 继续', 'e');
      break;
    case 'dialogue':
      action('继续', 'enter');
      break;
  }
}

function updateJournal(current: Game): void {
  const line = current.mode === 'dialogue' ? current.dialogue : current.prologue?.dlg;
  const speech = line?.lines[line.index];
  let heading = '';
  let detail = '';
  let location = '像素尽头';
  if (current.mode === 'play' || current.mode === 'dialogue') {
    location = current.inDungeon ? '腐朽地牢' : current.regionName();
  } else if (current.mode === 'prologue') {
    location = '第一幕 · 没画完的稿';
    if (current.prologue?.phase === 'recap') heading = '点击继续，前往晨星镇';
    else if (current.prologue?.phase === 'explore' && current.prologue.introT <= 0) heading = current.prologue.selectedLabel;
  } else if (current.mode === 'slots') {
    heading = current.slotMode === 'new' ? '选择新游戏的存档位置' : '选择要管理的存档';
    detail = current.slotMsg || '选择槽位后点确认，已有存档会再次询问。';
  }
  if (speech) {
    heading = speech.speaker;
    detail = speech.text;
  }
  if (zone.textContent !== location) zone.textContent = location;
  journal.hidden = !heading;
  journal.classList.toggle('focus-label', current.mode === 'prologue' && !speech && !!current.prologue && current.prologue.sel < 2);
  if (journal.firstElementChild!.textContent !== heading) journal.firstElementChild!.textContent = heading;
  if (journal.lastElementChild!.textContent !== detail) journal.lastElementChild!.textContent = detail;
}

let lastJournal = -Infinity;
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
  if (document.body.dataset.gameMode !== game.mode) syncMode(game);
  if (touchControls && document.body.classList.contains('portrait') && now - lastJournal > 120) {
    updateJournal(game);
    lastJournal = now;
  }
  if (touchControls && game.mode === 'play') touchControls.update(game.touchHudState());
  game.render();
  requestAnimationFrame(frame);
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // 首屏就绪后再预缓存，避免首次启动时并发拉取两套资源。
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
    .catch((error) => console.warn("[pwa] service worker registration failed", error));
}

status.textContent = "正在绘制晨星镇…";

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
    fitCanvas();
    syncMode(game);
    status.hidden = true;
    retry.hidden = true;
    document.body.dataset.ready = '1';
    requestAnimationFrame(frame);
    registerServiceWorker();
  })
  .catch((err: unknown) => {
    console.error(err);
    status.textContent = '素材加载失败，请检查网络后重试';
    retry.hidden = false;
  });
