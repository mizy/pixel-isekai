// 《转生剑与魔法异世界》入口 — 原生 Canvas 2D，逻辑分辨率 480×270 整数倍放大
import { loadAssets } from './assets';
import { H, W } from './config';
import { Game } from './game';
import { Input } from './input';

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
canvas.id = 'game-canvas';
app.appendChild(canvas);

const ctx = canvas.getContext('2d')!;
ctx.imageSmoothingEnabled = false;

function fitCanvas(): void {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / W, window.innerHeight / H)));
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const input = new Input();
input.attach(canvas, W, H);

let game: Game | null = null;
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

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
