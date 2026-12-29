// Time in seconds, offsets in logical world pixels. One strongest impulse per contact.
export function cameraImpulse(angle: number, magnitude: number, seconds: number, age: number) {
  if (!(age >= 0 && age < seconds)) return { x: 0, y: 0 };
  const u = age / seconds;
  const distance = Math.min(3, magnitude) * Math.cos(u * Math.PI * 2) * (1 - u) ** 2;
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}
export function createCamera() {
  let x = 0, y = 0, duration = 0, magnitude = 0;
  const position = Object.freeze({ get x() { return x; }, get y() { return y; } });
  let angle: number | undefined, span = 0;
  let closed = false;
  return Object.freeze({
    dispose() { if (!closed) { closed = true; x = y = duration = magnitude = 0; } },
    position,
    get duration() { return duration; },
    get magnitude() { return magnitude; },
    move(tx: number, ty: number, weight = 1) {
      if (closed || !Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(weight)) return;
      x += (tx - x) * weight;
      y += (ty - y) * weight;
    },
    shake(mag: number, seconds: number, direction?: number) {
      if (closed || !Number.isFinite(mag) || !Number.isFinite(seconds) || mag <= 0 || seconds <= 0) return;
      if (mag < magnitude && angle !== undefined) return;
      if (mag >= magnitude) {
        angle = Number.isFinite(direction) ? direction : undefined;
        span = seconds;
      }
      duration = angle === undefined ? Math.max(duration, seconds) : seconds;
      magnitude = Math.max(magnitude, mag);
    },
    advance(dt: number) {
      if (closed || !Number.isFinite(dt) || dt < 0) return;
      duration = Math.max(0, duration - dt);
      if (!duration) magnitude = 0;
    },
    reset() { x = y = duration = magnitude = 0; },
    offset(time: number) {
      const k = magnitude * Math.min(1, duration * 12);
      if (!k) return { x: 0, y: 0 };
      if (angle !== undefined) return cameraImpulse(angle, magnitude, span, Math.max(0, span - duration));
      return { x: Math.round(Math.sin(time * 91) * k), y: Math.round(Math.cos(time * 73) * 0.7 * k) };
    },
  });
}
