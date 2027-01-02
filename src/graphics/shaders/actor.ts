import { maxPages } from '../materials/actor-atlas';

const bindings = Array.from({ length: maxPages }, (_, i) => i);
const header = /* wgsl */ `
struct GlobalUniforms {
  uProjectionMatrix: mat3x3<f32>,
  uWorldTransformMatrix: mat3x3<f32>,
  uWorldColorAlpha: vec4<f32>,
  uResolution: vec2<f32>,
}
struct LocalUniforms {
  uTransformMatrix: mat3x3<f32>,
  uColor: vec4<f32>,
  uRound: f32,
}
@group(0) @binding(0) var<uniform> globalUniforms: GlobalUniforms;
@group(1) @binding(0) var<uniform> localUniforms: LocalUniforms;
${bindings.map(i => '@group(2) @binding(' + i + ') var page' + i + ': texture_2d<f32>;').join('\n')}
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) pixel: vec2<f32>,
  @location(1) @interpolate(flat) page: u32,
  @location(2) alpha: f32,
}
 `;
export const pointTransform = `
fn rotatePoint(p:vec2f,a:f32) -> vec2f {
  let c=cos(a); let s=sin(a);
  return vec2f(c*p.x-s*p.y,s*p.x+c*p.y);
}
`;
const project = `
  let p = (aPosition - aPose.xy) * aRect.zw;
  let world = aInstance.xy + aRect.xy + rotatePoint(p,aPose.z);
  let matrix = globalUniforms.uProjectionMatrix * globalUniforms.uWorldTransformMatrix * localUniforms.uTransformMatrix;
  let pos = matrix * vec3f(world, 1.);
  return Vertex(vec4f(pos.xy, 0., 1.), aCut.xy + aUV * aCut.zw, u32(aPage), aPose.w);
}
`;
const fragment = `
@fragment fn frag(v: Vertex) -> @location(0) vec4<f32> {
  let xy = vec2i(floor(v.pixel));
  switch v.page {
    ${bindings.map(i => 'case ' + i + 'u: { return textureLoad(page' + i + ', xy, 0) * v.alpha; }').join('\n')}
    default: { return vec4f(0.); }
  }
}
`;

export const actorTransform = `
struct PosePair {
  rect0: vec4<f32>, pivot0: vec4<f32>,
  rect1: vec4<f32>, pivot1: vec4<f32>,
  cut: vec4<f32>,
}
@group(2) @binding(${maxPages}) var<storage, read> poses: array<PosePair>;
`;
export const actorShader = header + pointTransform + actorTransform + `
@vertex fn vert(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>,
  @location(2) aInstance: vec4<f32>, @location(3) aPage: f32) -> Vertex {
  let keys = poses[u32(aInstance.w)];
  let aRect = mix(keys.rect0, keys.rect1, aInstance.z);
  let aPose = mix(keys.pivot0, keys.pivot1, aInstance.z);
  let aCut = keys.cut;
`+project+fragment;

// Reconstruct both interval endpoints in parent space before interpolating.
// This preserves authored absolute-space motion even under large rotations.
export const residentTransform = /* wgsl */ `
struct Bone {
  rect0: vec4<f32>, pivot0: vec4<f32>,
  rect1: vec4<f32>, pivot1: vec4<f32>,
  cut: vec4<f32>, link: vec4<f32>,
}
struct State { actor: vec4<f32>, blend: vec4<f32> }
struct Pose { rect: vec4<f32>, pivot: vec4<f32> }
@group(2) @binding(${maxPages}) var<storage, read> bones: array<Bone>;
@group(2) @binding(${maxPages+1}) var<storage, read> states: array<State>;
${pointTransform}
fn interval(index:u32, phase:f32) -> Pose {
  let bone=bones[index];
  var pos0=bone.rect0.xy; var pos1=bone.rect1.xy;
  var angle0=bone.pivot0.z; var angle1=bone.pivot1.z;
  var parent=i32(bone.link.y);
  for(var depth=0; parent>=0 && depth<16; depth++){
    let p=bones[u32(parent)];
    pos0=p.rect0.xy+rotatePoint(pos0,p.pivot0.z);
    pos1=p.rect1.xy+rotatePoint(pos1,p.pivot1.z);
    angle0+=p.pivot0.z; angle1+=p.pivot1.z;
    parent=i32(p.link.y);
  }
  var rect=mix(bone.rect0,bone.rect1,phase);
  rect.x=mix(pos0.x,pos1.x,phase); rect.y=mix(pos0.y,pos1.y,phase);
  var pivot=mix(bone.pivot0,bone.pivot1,phase);
  pivot.z=mix(angle0,angle1,phase);
  return Pose(rect,pivot);
}
fn solve(state:State, layer:u32) -> Pose {
  if(layer==0u){return interval(u32(state.blend.w),0.);}
  let a=interval(u32(state.actor.w)+layer-1u,state.actor.z);
  if(state.blend.z<=0.){return a;}
  let b=interval(u32(state.blend.x)+layer-1u,state.blend.y);
  return Pose(mix(a.rect,b.rect,state.blend.z),mix(a.pivot,b.pivot,state.blend.z));
}
`;
export const residentShader = header+residentTransform+`
@vertex fn vert(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>,
  @location(2) aCode: u32) -> Vertex {
  let state=states[aCode>>8u];
  let layer=aCode&255u;
  let aInstance=state.actor;
  let index=select(u32(aInstance.w)+layer-1u,u32(state.blend.w),layer==0u);
  let pose=solve(state,layer);
  let aRect=pose.rect;
  let aPose=pose.pivot;
  let aCut=bones[index].cut;
  let aPage=bones[index].link.x;
`+project+fragment;
