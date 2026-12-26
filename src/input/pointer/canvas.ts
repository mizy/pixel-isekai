/** One canvas owns the pending click. Replacing the backing surface cancels it. */
export function createPointer() {
  let target: HTMLCanvasElement | undefined;
  let width = 480;
  let height = 270;
  let offset = 0;
  let pending: { x: number; y: number } | null = null;
  function cancel() {
    pending = null;
  }
  function press(event: PointerEvent) {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    pending = {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * (height + 2 * offset) - offset,
    };
  }
  function dispose() {
    target?.removeEventListener('pointerdown', press);
    target = undefined;
    cancel();
  }
  function bindTarget(canvas: HTMLCanvasElement) {
    if (target === canvas) return;
    dispose();
    target = canvas;
    canvas.addEventListener('pointerdown', press);
  }
  return Object.freeze({
    attach(canvas: HTMLCanvasElement, logicalWidth: number, logicalHeight: number) {
      width = logicalWidth;
      height = logicalHeight;
      bindTarget(canvas);
    },
    bindTarget,
    dispose,
    cancel,
    offset: () => offset,
    setOffset(value: number) {
      offset = value;
    },
    takeClick() {
      const click = pending;
      cancel();
      return click;
    },
  });
}
