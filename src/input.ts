// 键盘 / 鼠标 / 触屏输入。pressed 集合每帧由游戏循环消费一次。
const PREVENT = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab']);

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

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** 屏幕虚拟按键按住的键 */
  private virtualDown = new Set<string>();
  /** 摇杆模拟量（-1..1），由虚拟摇杆写入 */
  private axisX = 0;
  private axisY = 0;
  private lastAxisDir: string | null = null;
  /** 是否处于触屏模式（由 main.ts 依据指针能力设置） */
  touchMode = false;
  clickX = -1;
  clickY = -1;
  private clickFlag = false;

  private onKeyDown = (e: KeyboardEvent): void => {
    const k = normalize(e);
    if (PREVENT.has(k)) e.preventDefault();
    if (!this.down.has(k)) this.pressed.add(k);
    this.down.add(k);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(normalize(e));
  };

  private onBlur = (): void => {
    this.down.clear();
    this.virtualDown.clear();
    this.axisX = 0;
    this.axisY = 0;
    this.lastAxisDir = null;
  };

  // 面板保持 480×270，竖屏按全宽缩放并纵向居中。
  panelOffset = 0;

  attach(canvas: HTMLCanvasElement, logicalW: number, logicalH: number): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', (ev) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.clickX = ((ev.clientX - rect.left) / rect.width) * logicalW;
      this.clickY = ((ev.clientY - rect.top) / rect.height) * (logicalH + this.panelOffset * 2) - this.panelOffset;
      this.clickFlag = true;
    });
  }

  /** 虚拟按键按下：本帧产生一次 pressed，同时进入按住状态（用于长按类操作） */
  pressVirtual(...keys: string[]): void {
    for (const k of keys) {
      if (!this.isDown(k)) this.pressed.add(k);
      this.virtualDown.add(k);
    }
  }

  releaseVirtual(...keys: string[]): void {
    for (const k of keys) this.virtualDown.delete(k);
  }

  /** 写入摇杆方向；推动方向切换时生成一次方向键 pressed，供菜单选择 */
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
      Math.abs(nx) > Math.abs(ny) ? (nx < 0 ? 'arrowleft' : 'arrowright') : ny < 0 ? 'arrowup' : 'arrowdown';
    if (dir !== this.lastAxisDir) {
      this.pressed.add(dir);
      this.lastAxisDir = dir;
    }
  }

  axis(): { x: number; y: number; mag: number } {
    return { x: this.axisX, y: this.axisY, mag: Math.hypot(this.axisX, this.axisY) };
  }

  /** 摇杆推到底：相当于按住 Shift 疾行 */
  isSprinting(): boolean {
    return Math.hypot(this.axisX, this.axisY) >= SPRINT_THRESHOLD;
  }

  isDown(k: string): boolean {
    return this.down.has(k) || this.virtualDown.has(k);
  }

  wasPressed(k: string): boolean {
    return this.pressed.has(k);
  }

  takeClick(): { x: number; y: number } | null {
    if (!this.clickFlag) return null;
    this.clickFlag = false;
    return { x: this.clickX, y: this.clickY };
  }

  endFrame(): void {
    this.pressed.clear();
  }
}
