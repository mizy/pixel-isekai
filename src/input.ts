// 键盘 / 鼠标输入。pressed 集合每帧由游戏循环消费一次。
const PREVENT = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab']);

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
  };

  attach(canvas: HTMLCanvasElement, logicalW: number, logicalH: number): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', (ev) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.clickX = ((ev.clientX - rect.left) / rect.width) * logicalW;
      this.clickY = ((ev.clientY - rect.top) / rect.height) * logicalH;
      this.clickFlag = true;
    });
  }

  isDown(k: string): boolean {
    return this.down.has(k);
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
