// 键盘 / 鼠标 / 触屏输入。pressed 集合每帧由游戏循环消费一次。
import { createPointer } from '../pointer/canvas';
const PREVENT = Object.freeze(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'space', 'tab']);

/** 触屏摇杆：小于该值的偏移视为居中 */
const DEADZONE = 0.22;

function normalize(e: KeyboardEvent): string {
  const k = e.key.toLowerCase();
  if (k === ' ') return 'space';
  if (k === 'escape') return 'escape';
  if (k === 'enter') return 'enter';
  return k;
}

export type Input = ReturnType<typeof Input>;
export type PressIntent = Readonly<{ key: string; generation: number }>;
export function Input(enqueue?: (intent: PressIntent) => void, canAttack?: () => boolean) {
  // A cancelled interaction must not flush simultaneous movement or attacks.
  let serial = 0, generation = 0;
  const cancelled = new Map<string, number>();
  const cancelEpoch = (key: string) => cancelled.get(key) ?? generation;
  function press(key: string) {
    if (enqueue) enqueue(Object.freeze({ key, generation: cancelEpoch(key) }));
    else self.pressed.add(key);
  }
  const pointer = createPointer(() => {
    if (!canAttack?.()) return false;
    if (!self.isDown('j')) press('j');
    return true;
  },()=>{cancelled.set('j',++serial);self.pressed.delete('j')});
  const self = {
    down: new Set<string>(),
    pressed: new Set<string>(),
    virtualDown: new Set<string>(),
    axisX: 0,
    axisY: 0,
    lastAxisDir: null as string | null,
    touchMode: false,
    onKeyDown: (e: KeyboardEvent): void => {
      const k = normalize(e);
      if (PREVENT.includes(k)) e.preventDefault();
      if (e.repeat) return;
      if (!self.down.has(k)) press(k);
      self.down.add(k);
    },
    onKeyUp: (e: KeyboardEvent): void => {
      self.down.delete(normalize(e));
    },
    onBlur: (): void => {
      generation = ++serial;
      cancelled.clear();
      self.pressed.clear();
      pointer.cancel();
      self.down.clear();
      self.virtualDown.clear();
      self.axisX = 0;
      self.axisY = 0;
      self.lastAxisDir = null;
    },
    attach(canvas: HTMLCanvasElement, logicalW: number, logicalH: number): void {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
      pointer.attach(canvas, logicalW, logicalH);
    },
    pressVirtual(...keys: string[]): void {
      for (const k of keys) {
        if (!this.isDown(k)) press(k);
        this.virtualDown.add(k);
      }
    },
    releaseVirtual(...keys: string[]): void {
      for (const k of keys) this.virtualDown.delete(k);
    },
    setAxis(x: number, y: number): void {
      const mag = Math.hypot(x, y);
      if (mag < DEADZONE) {
        this.axisX = 0;
        this.axisY = 0;
        this.lastAxisDir = null;
        return;
      }
      const scale = Math.min(1, mag);
      const nx = x / mag;
      const ny = y / mag;
      this.axisX = nx * scale;
      this.axisY = ny * scale;
      const dir =
        Math.abs(nx) > Math.abs(ny)
          ? nx < 0
            ? 'arrowleft'
            : 'arrowright'
          : ny < 0
            ? 'arrowup'
            : 'arrowdown';
      if (dir !== this.lastAxisDir) {
        press(dir);
        this.lastAxisDir = dir;
      }
    },
    axis(): { x: number; y: number; mag: number } {
      return { x: this.axisX, y: this.axisY, mag: Math.hypot(this.axisX, this.axisY) };
    },
    isSprinting(): boolean {
      // Movement and animation share the same gait, including virtual input.
      return !this.isDown('shift');
    },
    isDown(k: string): boolean {
      return (k === 'j' && pointer.attacking()) || this.down.has(k) || this.virtualDown.has(k);
    },
    wasPressed(k: string): boolean {
      return this.pressed.has(k);
    },
    endFrame(): void {
      this.pressed.clear();
    },
  };

  return Object.freeze({
    attach: self.attach.bind(self),
    cancel: self.onBlur,
    cancelEpoch,
    cancelVirtual(...keys: string[]) {
      self.releaseVirtual(...keys);
      for (const key of keys) {
        cancelled.set(key, ++serial);
        self.pressed.delete(key);
      }
    },
    acceptPress(intent: PressIntent) {
      if (intent.generation === cancelEpoch(intent.key)) self.pressed.add(intent.key);
    },
    rebindPointerTarget: pointer.bindTarget,
    pressVirtual: self.pressVirtual.bind(self),
    releaseVirtual: self.releaseVirtual.bind(self),
    setAxis: self.setAxis.bind(self),
    axis: self.axis.bind(self),
    isSprinting: self.isSprinting.bind(self),
    isDown: self.isDown.bind(self),
    wasPressed: self.wasPressed.bind(self),
    takeClick: pointer.takeClick,
    endFrame: self.endFrame.bind(self),
    get touchMode() {
      return self.touchMode;
    },
    get panelOffset() {
      return pointer.offset();
    },
    setTouchMode(value: boolean) {
      self.touchMode = value;
    },
    setPanelOffset(offset: number, left = 0) {
      pointer.setOffset(offset, left);
    },
    dispose() {
      window.removeEventListener('keydown', self.onKeyDown);
      window.removeEventListener('keyup', self.onKeyUp);
      window.removeEventListener('blur', self.onBlur);
      pointer.dispose();
      self.onBlur();
    },
  });
}
