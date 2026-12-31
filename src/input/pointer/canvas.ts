/** One canvas owns the pending click. Replacing the backing surface cancels it. */
export function createPointer(attack?: () => boolean,interrupted?:()=>void) {
  let target: HTMLCanvasElement | undefined;
  let width = 480;
  let height = 270;
  let offset = 0, left = 0;
  let pending: { x: number; y: number } | null = null;
  let mouse: number | null = null;
  function release(event: PointerEvent) {
    if (event.pointerId === mouse) {
      mouse=null;
      if(event.type!=='pointerup')interrupted?.();
    }
  }
  function cancel() {
    if(mouse!==null)interrupted?.();
    mouse = null;
    pending = null;
  }
  function press(event: PointerEvent) {
    if (!target) return;
    if (event.pointerType === 'mouse' && event.button === 0 && attack?.()) {
      mouse = event.pointerId;
      pending = null;
      target.setPointerCapture(event.pointerId);
      return;
    }
    const rect = target.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    pending = {
      x: ((event.clientX - rect.left) / rect.width) * (width + 2 * left) - left,
      y: ((event.clientY - rect.top) / rect.height) * (height + 2 * offset) - offset,
    };
  }
  function dispose() {
    target?.removeEventListener('pointerdown', press);
    target?.removeEventListener('pointerup', release);
    target?.removeEventListener('pointercancel', release);
    target?.removeEventListener('lostpointercapture', release);
    target = undefined;
    cancel();
  }
  function bindTarget(canvas: HTMLCanvasElement) {
    if (target === canvas) return;
    dispose();
    target = canvas;
    canvas.addEventListener('pointerdown', press);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
  }
  return Object.freeze({
    attach(canvas: HTMLCanvasElement, logicalWidth: number, logicalHeight: number) {
      width = logicalWidth;
      height = logicalHeight;
      bindTarget(canvas);
    },
    attacking: () => mouse !== null,
    bindTarget,
    dispose,
    cancel,
    offset: () => offset,
    setOffset(value: number, x = 0) {
      if (left !== x || offset !== value) pending = null;
      left = x;
      offset = value;
    },
    takeClick() {
      const click = pending;
      pending = null;
      return click;
    },
  });
}
