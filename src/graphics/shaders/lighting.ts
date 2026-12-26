// Pixel world lighting. RGB carries additive radiance, A masks emissive cores.
export const lightMap = /* wgsl */ `
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) radialUV: vec2<f32>,
  @location(1) light: vec4<f32>,
  @location(2) @interpolate(flat) grid: vec4<f32>,
  @location(3) @interpolate(flat) mask: vec4<f32>,
}
@vertex fn vert(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>,
                @location(2) aLight: vec4<f32>, @location(3) aGrid: vec4<f32>,
                @location(4) aMask: vec4<f32>) -> Vertex {
  return Vertex(vec4f(aPosition, 0., 1.), aUV, aLight, aGrid, aMask);
}
fn blocked(v: Vertex) -> bool {
  if (v.grid.z == 0.) { return false; }
  let delta = v.radialUV * vec2f(1., -1.) * v.grid.z;
  let stepDir = sign(delta);
  let stride = 1. / max(abs(delta), vec2f(0.000001));
  var cell = floor(v.grid.xy);
  let edge = cell + select(vec2f(0.), vec2f(1.), delta > vec2f(0.));
  var t = select(abs(edge - v.grid.xy) * stride, vec2f(2.), stepDir == vec2f(0.));
  for (var i = 0; i < 10; i++) {
    if (min(t.x, t.y) > 1.) { break; }
    if (t.x < t.y) { cell.x += stepDir.x; t.x += stride.x; }
    else { cell.y += stepDir.y; t.y += stride.y; }
    if (any(cell < vec2f(0.)) || any(cell >= vec2f(9.))) { break; }
    let bit = u32(cell.y * 9. + cell.x);
    if ((u32(v.mask[bit / 21u]) & (1u << (bit % 21u))) != 0u) { return true; }
  }
  return false;
}
@fragment fn frag(inVertex: Vertex) -> @location(0) vec4<f32> {
  let radius = min(1., length(inVertex.radialUV));
  if (radius >= 1. || blocked(inVertex)) { return vec4f(0.); }
  let lamp = max(1. - 1.28889 * radius, 0.71111 * (1. - radius));
  let attenuation = select(lamp, 1. - radius, inVertex.light.a > 0.);
  return inVertex.light * attenuation;
}
`;

const quad = /* wgsl */ `
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
}
@group(0) @binding(0) var field: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@vertex fn vert(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>) -> Vertex {
  return Vertex(vec4f(aPosition * vec2f(2., -2.) + vec2f(-1., 1.), 0., 1.), aUV);
}
`;

export const downsample = quad + /* wgsl */ `
fn emission(uv: vec2f) -> vec3f {
  let sampleColor = textureSample(field, linearSampler, uv);
  return sampleColor.rgb * sampleColor.a;
}
@fragment fn frag(v: Vertex) -> @location(0) vec4<f32> {
  let d = vec2f(0.5) / vec2f(textureDimensions(field));
  let e = vec2f(d.x, -d.y);
  return vec4f((emission(v.uv+d) + emission(v.uv-d) + emission(v.uv+e) + emission(v.uv-e)) * 0.25, 1.);
}
`;

export function blur(axis: 'x' | 'y') {
  return quad + /* wgsl */ `
@fragment fn frag(v: Vertex) -> @location(0) vec4<f32> {
  let stepUV = ${axis === 'x' ? 'vec2f(1., 0.)' : 'vec2f(0., 1.)'} / vec2f(textureDimensions(field));
  let a = textureSample(field, linearSampler, v.uv - stepUV * 1.2);
  let b = textureSample(field, linearSampler, v.uv);
  let c = textureSample(field, linearSampler, v.uv + stepUV * 1.2);
  return (a + c) * 0.3125 + b * 0.375;
}
`;
}

// Pixi filter inputs can be padded to a power of two. Only the scene uses
// padded UVs. Auxiliary maps always span the entire viewport.
export function composite(bloom: boolean) {
  return /* wgsl */ `
struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
}
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
}
@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var field: texture_2d<f32>;
@group(1) @binding(1) var linearSampler: sampler;
${bloom ? '' : `struct Ambient { shade: vec4<f32>, }
@group(1) @binding(2) var<uniform> ambient: Ambient;`}
@vertex fn vert(@location(0) aPosition: vec2<f32>) -> Vertex {
  let px = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;
  let ndc = (2. * px / gfu.uOutputTexture.xy - vec2f(1.)) * vec2f(1., gfu.uOutputTexture.z);
  return Vertex(vec4f(ndc, 0., 1.), aPosition);
}
@fragment fn frag(v: Vertex) -> @location(0) vec4<f32> {
  let uv = v.uv * gfu.uOutputFrame.zw * gfu.uInputSize.zw;
  let base = textureSample(uTexture, uSampler, clamp(uv, gfu.uInputClamp.xy, gfu.uInputClamp.zw));
  let light = textureSample(field, linearSampler, v.uv);
  ${bloom ? 'return vec4f(base.rgb + light.rgb * 0.18, base.a);' :
    `let color = mix(base.rgb, ambient.shade.rgb, ambient.shade.a);
  return vec4f(color + light.rgb * (1. - 0.1 * light.a), base.a);`}
}
`;
}
