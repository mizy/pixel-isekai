export type HudOverlay = ReturnType<typeof HudOverlay>;
export function HudOverlay(container: HTMLElement) {
  const self = {
    container,
    canvas: null as HTMLCanvasElement | null,
    ctx: null as CanvasRenderingContext2D | null,
    draw(target: HTMLCanvasElement, paint: (ctx: CanvasRenderingContext2D) => void): 'painted' | 'hidden' | 'unavailable' {
      if (!target.isConnected) {
        this.destroy();
        return 'hidden';
      }
      const parent = target.parentElement ?? this.container;
      const canvas = this.ensureCanvas(parent, target);
      const ctx = this.ctx;
      if (!ctx || ctx.isContextLost?.()) {
        this.destroy();
        return 'unavailable';
      }
      const rect = target.getBoundingClientRect();
      // Mirror the preview canvas backing (already DPR-scaled and capped) so HUD
      // pixels line up 1:1 with the world while CSS keeps the same viewport box.
      const width = target.width;
      const height = target.height;
      if (rect.width <= 0 || rect.height <= 0 || width <= 0 || height <= 0) {
        canvas.style.display = 'none';
        return 'hidden';
      }
      canvas.style.display = 'block';
      canvas.style.left = `${rect.left}px`;
      canvas.style.top = `${rect.top}px`;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
      paint(ctx);
      return 'painted';
    },
    destroy(): void {
      this.canvas?.remove();
      this.canvas = null;
      this.ctx = null;
    },
    ensureCanvas(parent: HTMLElement, target: HTMLCanvasElement): HTMLCanvasElement {
      if (!this.canvas) {
        const canvas = document.createElement('canvas');
        canvas.id = 'game-hud-overlay';
        canvas.setAttribute('aria-hidden', 'true');
        const style = canvas.style;
        style.position = 'fixed';
        style.display = 'block';
        style.pointerEvents = 'none';
        style.background = 'transparent';
        style.boxShadow = 'none';
        style.border = 'none';
        style.zIndex = '5';
        style.touchAction = 'none';
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
      }
      const canvas = this.canvas;
      if (canvas.parentElement !== parent || canvas.previousElementSibling !== target) {
        parent.insertBefore(canvas, target.nextSibling);
      }
      return canvas;
    },
  };

  return Object.freeze({ draw: self.draw.bind(self), destroy: self.destroy.bind(self) });
}
