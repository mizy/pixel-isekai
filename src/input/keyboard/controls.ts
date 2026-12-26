// 键盘 / 鼠标 / 触屏输入。pressed 集合每帧由游戏循环消费一次。
const PREVENT = Object.freeze(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab']);

/** 触屏摇杆：小于该值的偏移视为居中 */
const DEADZONE = 0.22;
/** 推到底超过该值触发疾行 */
const SPRINT_THRESHOLD = 0.9;

function normalize(e: KeyboardEvent): string {
  const k = e.key.toLowerCase();
  if (k === ' ') return 'space';
  if (k === 'escape') return 'escape';
  if (k === 'enter') return 'enter';
  return k;
}

export type Input = ReturnType<typeof Input>;
export function Input() {
  const self = {
    down: new Set<string>(),
    pressed: new Set<string>(),
    virtualDown: new Set<string>(),
    axisX: 0,
    axisY: 0,
    lastAxisDir: null as string | null,
    touchMode: false,
    clickX: -1,
    clickY: -1,
    clickFlag: false,
    onKeyDown: (e: KeyboardEvent): void => {
      const k = normalize(e);
      if (PREVENT.includes(k)) e.preventDefault();
      if (!self.down.has(k)) self.pressed.add(k);
      self.down.add(k);
    },
    onKeyUp: (e: KeyboardEvent): void => {
      self.down.delete(normalize(e));
    },
    onBlur: (): void => {
      self.pressed.clear();
      self.clickFlag = false;
      self.down.clear();
      self.virtualDown.clear();
      self.axisX = 0;
      self.axisY = 0;
      self.lastAxisDir = null;
    },
    panelOffset: 0,
    pointerTarget: null as HTMLCanvasElement | null,
    logicalW: 480,
    logicalH: 270,
    onPointerDown: (ev: PointerEvent): void => {
      const target = self.pointerTarget;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      self.clickX = ((ev.clientX - rect.left) / rect.width) * self.logicalW;
      self.clickY =
        ((ev.clientY - rect.top) / rect.height) * (self.logicalH + self.panelOffset * 2) - self.panelOffset;
      self.clickFlag = true;
    },
    attach(canvas: HTMLCanvasElement, logicalW: number, logicalH: number): void {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
      this.logicalW = logicalW;
      this.logicalH = logicalH;
      this.rebindPointerTarget(canvas);
    },
    rebindPointerTarget(canvas: HTMLCanvasElement): void {
      if (this.pointerTarget === canvas) return;
      this.pointerTarget?.removeEventListener('pointerdown', this.onPointerDown);
      this.pointerTarget = canvas;
      canvas.addEventListener('pointerdown', this.onPointerDown);
    },
    pressVirtual(...keys: string[]): void {
      for (const k of keys) {
        if (!this.isDown(k)) this.pressed.add(k);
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
        this.pressed.add(dir);
        this.lastAxisDir = dir;
      }
    },
    axis(): { x: number; y: number; mag: number } {
      return { x: this.axisX, y: this.axisY, mag: Math.hypot(this.axisX, this.axisY) };
    },
    isSprinting(): boolean {
      return Math.hypot(this.axisX, this.axisY) >= SPRINT_THRESHOLD;
    },
    isDown(k: string): boolean {
      return this.down.has(k) || this.virtualDown.has(k);
    },
    wasPressed(k: string): boolean {
      return this.pressed.has(k);
    },
    takeClick(): { x: number; y: number } | null {
      if (!this.clickFlag) return null;
      this.clickFlag = false;
      return { x: this.clickX, y: this.clickY };
    },
    endFrame(): void {
      this.pressed.clear();
    },
  };

  return Object.freeze({
    attach: self.attach.bind(self),
    rebindPointerTarget: self.rebindPointerTarget.bind(self),
    pressVirtual: self.pressVirtual.bind(self),
    releaseVirtual: self.releaseVirtual.bind(self),
    setAxis: self.setAxis.bind(self),
    axis: self.axis.bind(self),
    isSprinting: self.isSprinting.bind(self),
    isDown: self.isDown.bind(self),
    wasPressed: self.wasPressed.bind(self),
    takeClick: self.takeClick.bind(self),
    endFrame: self.endFrame.bind(self),
    get touchMode() {
      return self.touchMode;
    },
    get panelOffset() {
      return self.panelOffset;
    },
    setTouchMode(value: boolean) {
      self.touchMode = value;
    },
    setPanelOffset(offset: number) {
      self.panelOffset = offset;
    },
    dispose() {
      window.removeEventListener('keydown', self.onKeyDown);
      window.removeEventListener('keyup', self.onKeyUp);
      window.removeEventListener('blur', self.onBlur);
      self.pointerTarget?.removeEventListener('pointerdown', self.onPointerDown);
      self.pointerTarget = null;
      self.onBlur();
    },
  });
}
