import { W } from '../data';
import { mountWorldMap } from './worldMap';
import { hudTarget, questDetails } from '../ui';
import type { Game } from './sessions/game';

export function hudDetails(current: () => Game | null, cancel: () => void) {
  const dialog = document.createElement('dialog');
  dialog.id = 'hud-details';
  dialog.setAttribute('aria-labelledby', 'hud-heading');
  const close = document.createElement('button');
  close.textContent = '关闭';
  close.onclick = () => dialog.close();
  dialog.onpointerdown = e => {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      e.preventDefault();
      dialog.close();
    }
  };
  dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
  document.body.append(dialog);
  function open(kind: 'map' | 'quest') {
    const game = current();
    if (!game || game.mode !== 'play' || dialog.open || game.inDungeon) return;
    const d = game.buildHud();
    if (kind === 'map' ? !d.mapVisible : !d.questTitle) return;
    cancel();
    const heading = document.createElement('h2');
    heading.id = 'hud-heading';
    heading.textContent = kind === 'map' ? d.regionName : d.questTitle;
    dialog.replaceChildren(close, heading);
    if (kind === 'map') mountWorldMap(dialog,d,game.time,game.landmarks);
    for (const line of kind === 'map' ? [d.discoveryLine] : questDetails(d)) {
      const row = document.createElement('p');
      row.textContent = line;
      if (line === d.questProgress || line.startsWith('渡口支线')) row.className = 'highlight';
      dialog.append(row);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function press(e: PointerEvent) {
    const g = current();
    if (!g || g.mode !== 'play' || g.inDungeon || e.button !== 0 ||
      !(e.target instanceof HTMLCanvasElement) || e.target.id !== 'game-canvas-webgpu') return;
    const canvas = e.target, rect = canvas.getBoundingClientRect();
    const width = canvas.width / g.renderScale;
    const x = (e.clientX-rect.left) * width / rect.width - (width-W)/2;
    const y = (e.clientY-rect.top) * canvas.height / g.renderScale / rect.height - g.hudTop;
    const target = hudTarget(x, y, g.input.touchMode, g.hudWidth);
    if (target) open(target);
    if (dialog.open) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }
  function key(e: KeyboardEvent) {
    if (dialog.open) e.stopImmediatePropagation();
  }
  const listeners = new AbortController();
  const options = {capture: true, signal: listeners.signal};
  window.addEventListener('pointerdown', press, options);
  window.addEventListener('keydown', key, options);
  window.addEventListener('keyup', key, options);
  return {
    quest: () => open('quest'),
    paused: () => dialog.open,
    destroy() { listeners.abort(); dialog.remove(); },
  };
}
