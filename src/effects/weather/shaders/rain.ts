// Scene time drives the field. No actor, gameplay random stream or previous device is required.
export const rainShader = `
struct View { size: vec2f, time: f32, night: f32, scale: vec2f, offset: vec2f, count: u32 }
struct Drop { rect: vec4f, color: vec4f }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read_write> drops: array<Drop>;
override width: u32;
@compute @workgroup_size(width)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (i >= view.count || i >= arrayLength(&drops)) { return; }
  let seed = f32(i);
  let depth = fract(seed * 0.618034);
  let size = vec2f(1., 4. + floor(depth * 7.));
  let wind = vec2f(-42., 138. + 110. * depth);
  let xy = fract(vec2f(seed * 0.381, seed * 0.729) + wind * view.time / view.size);
  let pixel = floor(xy * (view.size + size) - size);
  drops[i].rect = vec4f(pixel * view.scale + view.offset, size * view.scale);
  drops[i].color = vec4f(0.51, 0.78, 1., 0.11 + 0.22 * depth);
}`;
