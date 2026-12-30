// 触屏虚拟摇杆 + 操作按键（DOM 覆盖层，指针事件支持多指同时操作）
// v1.6：右下大普攻与交互共用主键，技能、画笔、药水独立；菜单统一收纳行囊与暂停；适配安全区与横屏手机。
export type TouchButtonId =
  'attack' | 'jump' | 'skill1' | 'skill2' | 'skill3' | 'interact' | 'potion' | 'brush' | 'bag' | 'pause';

export interface TouchJumpState {
  /** 跳跃中且尚未触发空中普攻 */
  airborne: boolean;
  /** 空中已按过一次普攻，防连发 */
  armed: boolean;
}

type Hint = Readonly<{name:string; text:string; mp:number; shield:boolean}>;

export interface TouchBrushState {
  hint?: Hint | undefined;
  icon: number;
  /** 仅解锁与冷却，弱化实时战斗依赖 */
  cd: number;
  cdMax: number;
  locked: boolean;
}

export interface TouchSkillState {
  hint?: Hint;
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
  readonly objective?: Readonly<{title:string; lines:readonly string[]; progress:string}>;
  readonly indoor?:boolean;
  readonly canInteract: boolean;
  readonly attackFamily?: 'fist'|'bow'|'staff'|'sword'|'spear';
  readonly attackLocked: boolean;
  readonly potions: number;
  readonly brush: TouchBrushState;
  readonly jump?: TouchJumpState;
  skills: [TouchSkillState, TouchSkillState, TouchSkillState];
  /** 当前连段（0–2，-1 表示无连段） */
  combo?: number;
}

export interface TouchHandlers {
  onDown(id: TouchButtonId): void;
  onUp(id: TouchButtonId, cancelled?: boolean): void;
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

const BUTTONS: readonly { id: Exclude<TouchButtonId, 'interact'>; label: string; cls: string }[] = Object.freeze([
  { id: 'pause', label: '菜单', cls: 'mini pause' },
  { id: 'attack', label: '普攻', cls: 'a' },
  { id: 'jump', label: '跳跃', cls: 'jump' },
  { id: 'brush', label: '画笔', cls: 'brush' },
  { id: 'skill1', label: '火球', cls: 's1' },
  { id: 'skill2', label: '护体', cls: 's2' },
  { id: 'skill3', label: '跳斩', cls: 's3' },
  { id: 'potion', label: '药水', cls: 'h' },
]);

type StaticIcons = Readonly<Record<Exclude<TouchButtonId, 'brush' | 'skill1' | 'skill2' | 'skill3' | 'jump'>, number>>;

function setIcon(el: HTMLElement, icon: number) {
  if (el.dataset.icon === String(icon)) return;
  el.dataset.icon = String(icon);
  el.style.backgroundPosition = `${(icon % 8) * 100 / 7}% ${Math.floor(icon / 8) * 100 / 3}%`;
}

export function mountTouchControls(h: TouchHandlers, icons: StaticIcons): TouchControlHandle {
  const releases: (() => void)[] = [];
  let destroyed = false;
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.style.setProperty('--icons-url', `url("${ICON_SHEET}")`);

  // Local disclosure only. No game action is bound to the tracker.
  const tracker = document.createElement('button');
  tracker.type = 'button';
  tracker.id = 'quest-tracker';
  tracker.hidden = true;
  const title = document.createElement('strong');
  const goal = document.createElement('span');
  tracker.append(title, goal);
  tracker.setAttribute('aria-expanded','true');
  tracker.onclick = () => {
    if (destroyed) return;
    tracker.setAttribute('aria-expanded', String(tracker.getAttribute('aria-expanded') !== 'true'));
  };
  root.appendChild(tracker);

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
  const tip = document.createElement('div');
  tip.id = 'skill-tip';
  tip.hidden = true;
  const heading = document.createElement('strong');
  const detail = document.createElement('span');
  tip.append(heading,detail);
  root.appendChild(tip);
  let owner: number | null = null;
  let hud: TouchHudState | undefined;
  const info = (id: TouchButtonId) => id === 'brush' ? hud?.brush :
    id === 'skill1' ? hud?.skills[0] : id === 'skill2' ? hud?.skills[1] : id === 'skill3' ? hud?.skills[2] : undefined;
  const pad = document.createElement('div');
  pad.id = 'touch-buttons';
  let primary: 'attack' | 'interact' = 'attack';
  const buttons = {} as Record<Exclude<TouchButtonId, 'interact'>, {
    ico: HTMLDivElement; label: HTMLDivElement; cd: HTMLDivElement; btn: HTMLDivElement;
  }>;
  for (const def of BUTTONS) {
    const btn = document.createElement('div');
    btn.className = `tbtn ${def.cls}`;
    btn.dataset.act = def.id;
    if(def.id==='jump') btn.setAttribute('aria-label',def.label);
    const ico = document.createElement('div');
    ico.className = 'ico';
    if (def.id !== 'brush' && def.id !== 'skill1' && def.id !== 'skill2' && def.id !== 'skill3' && def.id !== 'jump')
      setIcon(ico, icons[def.id]);
    const label = document.createElement('div');
    label.className = 'tlabel';
    label.textContent = def.label;
    const cd = document.createElement('div');
    cd.className = 'cd';
    btn.appendChild(ico);
    btn.appendChild(label);
    btn.appendChild(cd);
    // A prompt can appear or disappear while a finger is down. Release the original action.
    let held: TouchButtonId = def.id;
    let pointer: number | null = null;
    let timer: number | undefined;
    let preview = false;
    let sent = false;
    let skill: string | undefined;
    const release = (tap = false) => {
      if (pointer === null) return;
      window.clearTimeout(timer);
      if (owner === pointer) { tip.hidden = true; owner = null; }
      pointer = null;
      btn.classList.remove('held');
      if (sent) h.onUp(held, !tap);
      else if (tap && !preview && !hud?.indoor && info(held)?.hint?.name === skill) {
        h.onDown(held);
        h.onUp(held);
      }
    };
    releases.push(() => release());
    const end = (ev: PointerEvent): void => {
      if (pointer !== ev.pointerId) return;
      release(ev.type === 'pointerup');
    };
    btn.addEventListener('contextmenu', ev => ev.preventDefault());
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
      held = def.id === 'attack' ? primary : def.id;
      const hint = info(held)?.hint;
      skill = hint?.name;
      sent = !hint || hint.shield;
      preview = false;
      if (sent) h.onDown(held);
      if (hint) timer = window.setTimeout(() => {
        if (pointer === null || destroyed) return;
        preview = true;
        const current = info(held);
        if (!current || current.hint?.name !== skill || hud?.indoor) return;
        owner = pointer;
        heading.textContent = hint.name + ' · ' + hint.mp + ' MP · 冷却 ' + Number(current.cdMax.toFixed(2)) + 's';
        detail.textContent = hint.text;
        tip.hidden = false;
      }, 420);
    });
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    buttons[def.id] = { ico, label, cd, btn };
    pad.appendChild(btn);
  }
  root.appendChild(pad);

  const updateSkill = (id: 'skill1' | 'skill2' | 'skill3', st: TouchSkillState): void => {
    const el = buttons[id];
    if (el.label.textContent !== st.label) el.label.textContent = st.label;
    const cooling = !st.locked && st.cd > 0.01;
    el.btn.classList.toggle('locked', st.locked);
    el.btn.classList.toggle('ready', st.ready);
    el.btn.classList.toggle('cooling', cooling);
    const seconds = st.cd >= 1 ? String(Math.ceil(st.cd)) : Math.max(0.1, st.cd).toFixed(1);
    const text = st.locked ? '锁' : cooling ? seconds : st.ready ? '' : 'MP';
    if (el.cd.textContent !== text) el.cd.textContent = text;
    setIcon(el.ico, st.icon);
    if (cooling) {
      const p = Math.max(0, Math.min(1, st.cd / Math.max(0.01, st.cdMax)));
      el.btn.style.setProperty('--cd', `${(p * 360).toFixed(0)}deg`);
    } else {
      el.btn.style.removeProperty('--cd');
    }
  };

  const update = (state: TouchHudState): void => {
    if (state.indoor && !hud?.indoor) cancel();
    hud = state;
    const { attack, potion, jump, brush } = buttons;
    for(const id of ['skill1','skill2','skill3','brush','potion'] as const){
      if(buttons[id].btn.hidden!==!!state.indoor)buttons[id].btn.hidden=!!state.indoor;
    }
    const hideJump = !!state.indoor;
    if (jump.btn.hidden !== hideJump) jump.btn.hidden = hideJump;
    const hidePrimary=!!state.indoor&&!state.canInteract;
    if(attack.btn.hidden!==hidePrimary)attack.btn.hidden=hidePrimary;
    const objective = state.objective;
    if (tracker.hidden === !!objective) tracker.hidden = !objective;
    if (objective) {
      const line = objective.lines.find(Boolean)?.split('\n')[0] || objective.progress;
      if (title.textContent !== objective.title) title.textContent = objective.title;
      if (goal.textContent !== line) goal.textContent = line;
    }
    const next = state.canInteract ? 'interact' : 'attack';
    if (primary !== next) {
      primary = next;
      attack.btn.dataset.act = next;

      setIcon(attack.ico, icons[next]);
    }
    const family = state.canInteract ? '' : state.attackFamily ?? 'sword';
    const label = family ? ({fist:'连拳',staff:'横扫',bow:'射击',sword:'普攻',spear:'突刺'})[family] : '交互';
    if (attack.ico.dataset.family !== family) attack.ico.dataset.family = family;
    if(attack.label.textContent!==label)attack.label.textContent=label;
    const locked = !state.canInteract && state.attackLocked;
    attack.btn.classList.toggle('locked', locked);
    const lock = locked ? '锁' : '';
    if (attack.cd.textContent !== lock) attack.cd.textContent = lock;
    potion.btn.classList.toggle('locked', state.potions === 0);
    const count = String(state.potions);
    if (potion.cd.textContent !== count) potion.cd.textContent = count;
    const brushCooling = !state.brush.locked && state.brush.cd > 0.01;
    brush.btn.classList.toggle('locked', state.brush.locked);
    brush.btn.classList.toggle('cooling', brushCooling);
    brush.btn.classList.toggle('ready', !state.brush.locked && !brushCooling);
    setIcon(brush.ico, state.brush.icon);
    const brushText = state.brush.locked ? '锁' : brushCooling
      ? (state.brush.cd >= 1 ? String(Math.ceil(state.brush.cd)) : Math.max(0.1, state.brush.cd).toFixed(1)) : '';
    if (brush.cd.textContent !== brushText) brush.cd.textContent = brushText;
    if (brushCooling) {
      const p = Math.max(0, Math.min(1, state.brush.cd / Math.max(0.01, state.brush.cdMax)));
      brush.btn.style.setProperty('--cd', `${(p * 360).toFixed(0)}deg`);
    } else {
      brush.btn.style.removeProperty('--cd');
    }
    jump.btn.classList.toggle('airborne', !!state.jump?.airborne);
    jump.btn.classList.toggle('armed', !!state.jump?.armed);
    for (const [i, id] of (['skill1', 'skill2', 'skill3'] as const).entries()) {
      const button = buttons[id].btn;
      const slot = String(i + 1);
      if (button.dataset.position !== slot) button.dataset.position = slot;
      updateSkill(id, state.skills[i]!);
    }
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
