// 触屏虚拟摇杆 + 操作按键（DOM 覆盖层，指针事件支持多指同时操作）
// v1.6：右下大普攻 + 3 个技能槽（对应 K/L/U）+ 交互/药水；左上「行囊」、右上「暂停」；适配安全区与横屏手机。
export type TouchButtonId =
  'attack' | 'skill1' | 'skill2' | 'skill3' | 'interact' | 'potion' | 'bag' | 'pause';

export interface TouchSkillState {
  label: string;
  icon: number;
  /** 剩余冷却秒数 */
  cd: number;
  /** 冷却总时长（秒） */
  cdMax: number;
  locked: boolean;
  /** 当前是否可释放（解锁 + 冷却结束 + MP 足够） */
  ready: boolean;
}

export interface TouchHudState {
  skills: [TouchSkillState, TouchSkillState, TouchSkillState];
  /** 当前连段（0–2，-1 表示无连段） */
  combo?: number;
}

export interface TouchHandlers {
  onDown(id: TouchButtonId): void;
  onUp(id: TouchButtonId): void;
  onAxis(x: number, y: number): void;
}

export interface TouchControlHandle {
  readonly root: HTMLElement;
  cancel(): void;
  destroy(): void;
  /** 每帧由 main.ts 调用：刷新技能图标、冷却遮罩与锁定态 */
  update(state: TouchHudState): void;
}

const ICON_SHEET = `${import.meta.env.BASE_URL}assets/ui/icons.png`;

const BUTTONS: readonly { id: TouchButtonId; label: string; cls: string }[] = Object.freeze([
  { id: 'bag', label: '行囊', cls: 'mini bag' },
  { id: 'pause', label: '暂停', cls: 'mini pause' },
  { id: 'attack', label: '普攻', cls: 'a' },
  { id: 'skill1', label: '火球', cls: 's1' },
  { id: 'skill2', label: '改写', cls: 's2' },
  { id: 'skill3', label: '跳斩', cls: 's3' },
  { id: 'interact', label: '交互', cls: 'e' },
  { id: 'potion', label: '药水', cls: 'h' },
]);

/** 长按自动连击的按钮（普攻） */
const REPEAT_IDS = Object.freeze<TouchButtonId[]>(['attack']);
const REPEAT_DELAY = 260;
const REPEAT_INTERVAL = 190;

export function mountTouchControls(h: TouchHandlers): TouchControlHandle {
  const releases: (() => void)[] = [];
  let destroyed = false;
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.style.setProperty('--icons-url', `url("${ICON_SHEET}")`);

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
    if (destroyed || joyPointer !== null) return;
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
  const skillEls: Partial<
    Record<
      TouchButtonId,
      { ico: HTMLDivElement; label: HTMLDivElement; cd: HTMLDivElement; btn: HTMLDivElement }
    >
  > = {};
  for (const def of BUTTONS) {
    const btn = document.createElement('div');
    btn.className = `tbtn ${def.cls}`;
    btn.dataset.act = def.id;
    const ico = document.createElement('div');
    ico.className = 'ico';
    ico.style.display = 'none';
    const label = document.createElement('div');
    label.className = 'tlabel';
    label.textContent = def.label;
    const cd = document.createElement('div');
    cd.className = 'cd';
    btn.appendChild(ico);
    btn.appendChild(label);
    btn.appendChild(cd);
    let pointer: number | null = null;
    let generation = 0;
    let repeatDelay: number | null = null;
    let repeatTimer: number | null = null;
    const stopRepeat = (): void => {
      generation++;
      if (repeatDelay !== null) window.clearTimeout(repeatDelay);
      if (repeatTimer !== null) window.clearInterval(repeatTimer);
      repeatDelay = null;
      repeatTimer = null;
    };
    releases.push(() => {
      stopRepeat();
      if (pointer === null) return;
      pointer = null;
      btn.classList.remove('held');
      h.onUp(def.id);
    });
    const end = (ev: PointerEvent): void => {
      if (pointer !== ev.pointerId) return;
      pointer = null;
      stopRepeat();
      btn.classList.remove('held');
      h.onUp(def.id);
    };
    btn.addEventListener('pointerdown', (ev) => {
      if (destroyed || pointer !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      pointer = ev.pointerId;
      try {
        btn.setPointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      btn.classList.add('held');
      const held = ++generation;
      h.onDown(def.id);
      if (held === generation && REPEAT_IDS.includes(def.id)) {
        repeatDelay = window.setTimeout(() => {
          if (held !== generation) return;
          repeatTimer = window.setInterval(() => {
            if (held !== generation) return;
            h.onUp(def.id);
            if (held === generation) h.onDown(def.id);
          }, REPEAT_INTERVAL);
        }, REPEAT_DELAY);
      }
    });
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    if (def.id === 'skill1' || def.id === 'skill2' || def.id === 'skill3') {
      skillEls[def.id] = { ico, label, cd, btn };
    }
    pad.appendChild(btn);
  }
  root.appendChild(pad);

  const updateSkill = (id: 'skill1' | 'skill2' | 'skill3', st: TouchSkillState): void => {
    const el = skillEls[id];
    if (!el) return;
    const label = st.locked ? '未解锁' : st.label;
    if (el.label.textContent !== label) el.label.textContent = label;
    el.btn.classList.toggle('locked', st.locked);
    el.btn.classList.toggle('ready', st.ready);
    const cooling = !st.locked && st.cd > 0.05;
    el.btn.classList.toggle('cooling', cooling);
    const text = st.locked ? '锁' : cooling ? (st.cd >= 1 ? String(Math.ceil(st.cd)) : st.cd.toFixed(1)) : '';
    if (el.cd.textContent !== text) el.cd.textContent = text;
    if (st.icon >= 0) {
      el.ico.style.display = 'block';
      el.ico.style.backgroundPosition = `-${(st.icon % 8) * 24}px -${Math.floor(st.icon / 8) * 24}px`;
    }
    if (cooling) {
      const p = Math.max(0, Math.min(1, st.cd / Math.max(0.01, st.cdMax)));
      el.btn.style.setProperty('--cd', `${(p * 360).toFixed(0)}deg`);
    } else {
      el.btn.style.removeProperty('--cd');
    }
  };

  const update = (state: TouchHudState): void => {
    updateSkill('skill1', state.skills[0]);
    updateSkill('skill2', state.skills[1]);
    updateSkill('skill3', state.skills[2]);
  };

  function cancel() {
    for (const release of releases) release();
    if (joyPointer === null) return;
    joyPointer = null;
    knob.style.transform = 'translate(0px, 0px)';
    joy.classList.remove('active');
    h.onAxis(0, 0);
  }

  return {
    root,
    update,
    cancel,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancel();
      root.remove();
    },
  };
}
