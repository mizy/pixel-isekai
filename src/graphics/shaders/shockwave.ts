/**
 * WGSL shockwave pass applied to the renderer's own scene RenderTexture.
 *
 * It follows PixiJS 8's filter bind-group contract:
 *   group(0) binding(0): global filter uniforms (uInputSize, uInputClamp, ...)
 *   group(0) binding(1): the scene texture being post-processed
 *   group(0) binding(2): its sampler
 *   group(1) binding(0): this filter's world-space shockwave uniforms
 *
 * The pass reads the scene texture and writes to Pixi's separate filter output
 * target, so no attachment is ever sampled while being written.
 */
export const SHOCKWAVE_WGSL = /* wgsl */ `
struct GlobalFilterUniforms {
  uInputSize: vec4<f32>,
  uInputPixel: vec4<f32>,
  uInputClamp: vec4<f32>,
  uOutputFrame: vec4<f32>,
  uGlobalFrame: vec4<f32>,
  uOutputTexture: vec4<f32>,
};

struct ShockwaveUniforms {
  uCenterPx: vec2<f32>,
  uRadiusPx: f32,
  uThicknessPx: f32,
  uStrength: f32,
  uProgress: f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> shockwaveUniforms: ShockwaveUniforms;

struct VSOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

fn filterVertexPosition(aPosition: vec2<f32>) -> vec4<f32> {
  var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;
  position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;
  return vec4<f32>(position, 0.0, 1.0);
}

fn filterTextureCoord(aPosition: vec2<f32>) -> vec2<f32> {
  return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

@vertex
fn mainVertex(@location(0) aPosition: vec2<f32>) -> VSOutput {
  return VSOutput(filterVertexPosition(aPosition), filterTextureCoord(aPosition));
}

@fragment
fn mainFragment(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let safeUv = clamp(uv, gfu.uInputClamp.xy, gfu.uInputClamp.zw);
  let base = textureSample(uTexture, uSampler, safeUv);

  // uv is normalised to the input texture; uInputSize.xy converts to pixels.
  let pixel = uv * gfu.uInputSize.xy;
  let delta = pixel - shockwaveUniforms.uCenterPx;
  let dist = length(delta);
  let band = max(shockwaveUniforms.uThicknessPx, 0.001);
  let ringCoord = (dist - shockwaveUniforms.uRadiusPx) / band;
  let ring = max(0.0, 1.0 - ringCoord * ringCoord);
  let wave = ring * ring * shockwaveUniforms.uStrength * (1.0 - shockwaveUniforms.uProgress);

  let direction = delta / max(dist, 0.0001);
  let offsetUv = direction * wave * band * 0.85 * gfu.uInputSize.zw;
  let sampleUv = clamp(uv - offsetUv, gfu.uInputClamp.xy, gfu.uInputClamp.zw);
  let warped = textureSample(uTexture, uSampler, sampleUv);
  let glow = vec3<f32>(0.32, 0.52, 0.72) * wave * 0.35;
  return vec4<f32>(warped.rgb + glow, warped.a);
}
`;

export interface ShockwaveUniformValues {
  readonly centerPxX: number;
  readonly centerPxY: number;
  readonly radiusPx: number;
  readonly thicknessPx: number;
  readonly strength: number;
  readonly progress: number;
}

/** Ease-out expansion for an impact ring. */
export function shockwaveRadiusFactor(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return 0.25 + 0.75 * (1 - (1 - t) * (1 - t));
}
