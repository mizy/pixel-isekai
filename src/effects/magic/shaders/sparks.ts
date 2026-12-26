import { IMPACT_SPARKS as fx } from '../../../data';

// Sparks per impact. Positions are analytic, so a suspended tab never needs
// to replay missed frames. Only spawn origins and the camera cross the bus.
export const shader = `
struct View { camera:vec2f, size:vec2f, time:f32, count:u32, pad:vec2f }
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage, read> origins:array<vec4f>;
@group(0) @binding(2) var<storage, read_write> particles:array<vec4f>;
override width:u32;
@compute @workgroup_size(width)
fn main(@builtin(global_invocation_id) gid:vec3u) {
  let i=gid.x;
  if(i>=view.count){return;}
  let origin=origins[i/${fx.perImpact}u];
  let t=view.time-origin.z;
  let seed=f32(i%${fx.perImpact}u);
  let a=seed*${fx.angle}+origin.w;
  let speed=${fx.minSpeed}.+fract(seed*${fx.speedSeed})*${fx.speedSpread}.;
  let pos=origin.xy+vec2f(cos(a),sin(a))*speed*t+vec2f(0.,${fx.gravity}.*t*t);
  let fade=clamp(1.-t*(${fx.fadeRate}.+fract(seed*${fx.fadeSeed})),0.,1.);
  let ndc=((pos-view.camera)/view.size*2.-1.)*vec2f(1.,-1.);
  particles[i]=vec4f(ndc,fade/view.size*2.);
}`;
