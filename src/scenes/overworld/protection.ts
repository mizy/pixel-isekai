type ShieldState = Readonly<{
  x: number;
  y: number;
  barrierT: number;
  starlightT?: number;
  starlightCharges?: number;
}>;

// A temporary defensive effect follows the actor. It does not describe a target or hit area.
export function paintProtection(
  ctx: CanvasRenderingContext2D,
  player: ShieldState,
  time: number,
  camX = 0,
  camY = 0,
  center?: Readonly<{ x: number; y: number }>,
  tint = true,
) {
  if (player.barrierT > 0) {
    const sx = Math.round(player.x - camX);
    const sy = Math.round(player.y - camY);
    const blink = 0.5 + 0.35 * Math.sin(time * 12);
    ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
    ctx.setLineDash([]);
    if (tint) {
      ctx.fillStyle = `rgba(127,231,255,${(blink * 0.12).toFixed(2)})`;
      ctx.fillRect(sx - 14, sy - 42, 28, 42);
    }
  }
  if ((player.starlightT ?? 0) > 0 && (player.starlightCharges ?? 0) > 0) {
    const sx = Math.round((center?.x ?? player.x) - camX);
    const sy = Math.round((center?.y ?? player.y - 20) - camY);
    const pulse = 0.55 + 0.35 * Math.sin(time * 8);
    ctx.strokeStyle = `rgba(155,230,255,${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 19, 23, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
