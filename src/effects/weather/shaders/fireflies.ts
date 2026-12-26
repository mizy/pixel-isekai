import { FIREFLIES as fx } from '../../../data';

// Same logical pixel grid and palette as paintNightFireflies. Transform only
// after snapping so zoom and backing resolution do not change the flight path.
export const shader = `
struct View {
  size: vec2f, time: f32, night: f32,
  scale: vec2f, offset: vec2f,
  count: u32,
}
struct Instance { rect: vec4f, color: vec4f }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read_write> particles: array<Instance>;
override width: u32;
@compute @workgroup_size(width)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (i >= view.count) { return; }
  let seed = f32(i);
  let phase = view.time * (${fx.speed} + f32(i % ${fx.speedGroups}u) * ${fx.speedStep});
  let wave = vec2f(sin(seed * ${fx.xPhase} + phase), cos(seed * ${fx.yPhase} + phase * ${fx.yRate}));
  let pixel = floor((wave * 0.5 + 0.5) * view.size + 0.5);
  let side = select(1., 2., i % ${fx.largeEvery}u == 0u);
  let alpha = view.night * (${fx.alpha} + ${fx.pulse} * abs(sin(view.time * ${fx.frequency}. + seed * ${fx.pulsePhase})));
  let rgb = select(vec3f(${fx.mint.join('.,')}.), vec3f(${fx.gold.join('.,')}.), i % ${fx.goldEvery}u == 0u);
  particles[i].rect = vec4f(pixel * view.scale + view.offset, side * view.scale);
  particles[i].color = vec4f(rgb / 255., floor(alpha * 100. + 0.5) / 100.);
}`;
