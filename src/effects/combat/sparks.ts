import { createComputeKernel } from '../../compute';

// 64 sparks per impact. Positions are analytic, so a suspended tab never needs
// to replay missed frames. Only spawn origins and the camera cross the bus.
const shader = `
struct View { camera:vec2f, size:vec2f, time:f32, count:u32, pad:vec2f }
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage, read> origins:array<vec4f>;
@group(0) @binding(2) var<storage, read_write> particles:array<vec4f>;
override width:u32;
@compute @workgroup_size(width)
fn main(@builtin(global_invocation_id) gid:vec3u) {
  let i=gid.x;
  if(i>=view.count){return;}
  let origin=origins[i/64u];
  let t=view.time-origin.z;
  let seed=f32(i%64u);
  let a=seed*2.399963+origin.w;
  let speed=20.+fract(seed*0.618)*75.;
  let pos=origin.xy+vec2f(cos(a),sin(a))*speed*t+vec2f(0.,60.*t*t);
  let fade=clamp(1.-t*(2.+fract(seed*0.17)),0.,1.);
  let ndc=((pos-view.camera)/view.size*2.-1.)*vec2f(1.,-1.);
  particles[i]=vec4f(ndc,fade/view.size*2.);
}`;
export function createSparkKernel(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  return createComputeKernel(device, shader, 'Fire impact simulation', 64, bindings);
}
