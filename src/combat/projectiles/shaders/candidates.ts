import { createComputeKernel } from '../../../compute';

// One vec4 per segment (from.xy, to.xy), one vec4 per circle (center.xy,
// radius, reserved). One invocation owns a complete mask, avoiding atomics.
// The slack covers Float32 rounding at map scale. CPU resolves exact contact.
const shader = `
@group(0) @binding(0) var<storage,read> shots:array<vec4f>;
@group(0) @binding(1) var<storage,read> actors:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> masks:array<u32>;
override width:u32;
@compute @workgroup_size(width)
fn main(@builtin(global_invocation_id) gid:vec3u){
 let offset=gid.x;
 let columns=(arrayLength(&actors)+31u)/32u;
 if(offset>=arrayLength(&masks)||columns==0u){return;}
 let row=offset/columns;
 if(row>=arrayLength(&shots)){return;}
 let segment=shots[row];
 let low=min(segment.xy,segment.zw);
 let high=max(segment.xy,segment.zw);
 let first=(offset%columns)*32u;
 var mask=0u;
 for(var i=0u;i<32u&&first+i<arrayLength(&actors);i++){
   let actor=actors[first+i];
   let radius=vec2f(actor.z+0.015625);
   if(all(actor.xy+radius>=low)&&all(actor.xy-radius<=high)){
      mask=mask|(1u<<i);
   }
 }
 masks[offset]=mask;
}`;

export function candidateLayout(shots: number, actors: number) {
  if (![shots, actors].every((n) => Number.isSafeInteger(n) && n >= 0)) throw new RangeError('Invalid batch');
  const columns = Math.ceil(actors / 32);
  const words = shots * columns;
  if (!Number.isSafeInteger(words) || words > 0x3fffffff) throw new RangeError('Candidate overflow');
  return { columns, words, bytes: words * 4 };
}
export async function createCandidateKernel(
  device: GPUDevice,
  shots: GPUBufferBinding,
  actors: GPUBufferBinding,
  output: GPUBufferBinding,
) {
  const size = (v: GPUBufferBinding) => v.size ?? v.buffer.size - (v.offset ?? 0);
  const layout = candidateLayout(size(shots) / 16, size(actors) / 16);
  if (!layout.words || size(output) !== layout.bytes) throw new RangeError('Candidate binding shape');
  const pipeline = await createComputeKernel(device, shader, 'Projectile bounds', 64, [
    shots,
    actors,
    output,
  ]);
  return Object.freeze({ encode: (encoder: GPUCommandEncoder) => pipeline.encode(encoder, layout.words) });
}
