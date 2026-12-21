// 触屏虚拟摇杆 + 操作按键（DOM 覆盖层，指针事件支持多指同时操作）
export type TouchButtonId = 'attack' | 'cast' | 'rewrite' | 'interact' | 'potion' | 'bag' | 'pause';

export interface TouchHandlers {
  onDown(id: TouchButtonId): void;
  onUp(id: TouchButtonId): void;
  onAxis(x: number, y: number): void;
}

const BUTTONS: { id: TouchButtonId; label: string; cls: string }[] = [
  { id: 'bag', label: '行囊', cls: 'mini bag' },
  { id: 'pause', label: '暂停', cls: 'mini pause' },
  { id: 'attack', label: '挥剑', cls: 'a' },
  { id: 'cast', label: '火球', cls: 'k' },
  { id: 'rewrite', label: '改写', cls: 'l' },
  { id: 'interact', label: '交互', cls: 'e' },
  { id: 'potion', label: '药水', cls: 'h' },
];

/** 长按自动连击的按钮（挥剑） */
const REPEAT_IDS = new Set<TouchButtonId>(['attack']);
const REPEAT_DELAY = 260;
const REPEAT_INTERVAL = 190;

export function mountTouchControls(h: TouchHandlers): HTMLElement {
  const root = document.createElement('div');
  root.id = 'touch-controls';

  // 摇杆
  const joy = document.createElement('div');
  joy.id = 'joystick';
  const knob = document.createElement('div');
  knob.id = 'joystick-knob';
  joy.appendChild(knob);
  root.appendChild(joy);

  let joyPointer: number | null = null;
  const moveJoy = (ev: PointerEvent): void => {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width * 0.34;
    let dx = (ev.clientX - cx) / radius;
    let dy = (ev.clientY - cy) / radius;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    knob.style.transform = `translate(${(dx * radius).toFixed(1)}px, ${(dy * radius).toFixed(1)}px)`;
    joy.classList.toggle('active', mag > 0.22);
    h.onAxis(dx, dy);
  };
  const endJoy = (ev: PointerEvent): void => {
    if (joyPointer !== ev.pointerId) return;
    joyPointer = null;
    knob.style.transform = 'translate(0px, 0px)';
    joy.classList.remove('active');
    h.onAxis(0, 0);
  };
  joy.addEventListener('pointerdown', (ev) => {
    if (joyPointer !== null) return;
    ev.preventDefault();
    joyPointer = ev.pointerId;
    try {
      joy.setPointerCapture(ev.pointerId);
    } catch {
      /* 某些浏览器不支持捕获，忽略 */
    }
    moveJoy(ev);
  });
  joy.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === joyPointer) moveJoy(ev);
  });
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);
  joy.addEventListener('lostpointercapture', endJoy);

  // 按键
  const pad = document.createElement('div');
  pad.id = 'touch-buttons';
  for (const def of BUTTONS) {
    const btn = document.createElement('div');
    btn.className = `tbtn ${def.cls}`;
    btn.textContent = def.label;
    btn.dataset.act = def.id;
    let pointer: number | null = null;
    let repeatDelay: number | null = null;
    let repeatTimer: number | null = null;
    const stopRepeat = (): void => {
      if (repeatDelay !== null) window.clearTimeout(repeatDelay);
      if (repeatTimer !== null) window.clearInterval(repeatTimer);
      repeatDelay = null;
      repeatTimer = null;
    };
    const end = (ev: PointerEvent): void => {
      if (pointer !== ev.pointerId) return;
      pointer = null;
      stopRepeat();
      btn.classList.remove('held');
      h.onUp(def.id);
    };
    btn.addEventListener('pointerdown', (ev) => {
      if (pointer !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      pointer = ev.pointerId;
      try {
        btn.setPointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      btn.classList.add('held');
      h.onDown(def.id);
      if (REPEAT_IDS.has(def.id)) {
        repeatDelay = window.setTimeout(() => {
          repeatTimer = window.setInterval(() => {
            h.onUp(def.id);
            h.onDown(def.id);
          }, REPEAT_INTERVAL);
        }, REPEAT_DELAY);
      }
    });
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    pad.appendChild(btn);
  }
  root.appendChild(pad);
  return root;
}
