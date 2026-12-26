export type ParticleFactory = (
  device: GPUDevice,
  bindings: readonly GPUBufferBinding[],
) => Promise<{
  stageOrigin?(slot: number, x: number, y: number, time: number): void;
  encodeRain?(encoder: GPUCommandEncoder, count: number): void;
  encode(encoder: GPUCommandEncoder, count: number): void;
}>;

export async function createParticleDraw(
  device: GPUDevice,
  context: GPUCanvasContext,
  factory: ParticleFactory,
  params: GPUBuffer,
  instances: Required<GPUBufferBinding>,
  layout: {
    readonly shader: string;
    readonly inputs?: readonly GPUBufferBinding[];
    readonly vertexColumns: number;
    readonly additive?: boolean;
  },
) {
  const bindings = [{ buffer: params }, ...(layout.inputs ?? []), instances];
  const kernel = await factory(device, bindings);
  const pipeline = await createInstancePipeline(device, context, instances.buffer.label, layout);
  const draw = (data: Float32Array<ArrayBuffer>, count: number, rain = false, targets?: readonly GPUTexture[]) => {
    if (!count) return;
    const encoder = device.createCommandEncoder({ label: instances.buffer.label });
    if (rain && !kernel.encodeRain) return false;
    (rain ? kernel.encodeRain! : kernel.encode)(encoder, count);
    device.queue.writeBuffer(params, 0, data);
    // The same computed vertices feed scene color and the half-resolution emission map.
    for (const target of targets ?? [context.getCurrentTexture()]) {
      const pass = encoder.beginRenderPass({
        label: targets ? 'Impact attachment' : 'Screen particles',
        colorAttachments: [{ view: target.createView(), loadOp: 'load', storeOp: 'store' }],
      });
      pass.setPipeline(pipeline);
      pass.setVertexBuffer(0, instances.buffer, instances.offset, instances.size);
      pass.draw(4, count);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  };
  return Object.assign(draw, { stageOrigin: kernel.stageOrigin });
}

export function createInstancePipeline(
  device: GPUDevice,
  context: GPUCanvasContext,
  label: string,
  layout: {
    readonly shader: string;
    readonly vertexColumns: number;
    readonly additive?: boolean;
    readonly blend?: GPUBlendState;
  },
) {
  const module = device.createShaderModule({ code: layout.shader, label });
  const attributes = Array.from(
    { length: layout.vertexColumns },
    (_, shaderLocation): GPUVertexAttribute => ({
      shaderLocation,
      offset: shaderLocation * 16,
      format: 'float32x4',
    }),
  );
  const target: GPUColorTargetState = {
    format: context.getConfiguration()?.format ?? navigator.gpu.getPreferredCanvasFormat(),
  };
  if (layout.additive) {
    target.blend = {
      color: { srcFactor: 'src-alpha', dstFactor: 'one' },
      alpha: { srcFactor: 'one', dstFactor: 'one' },
    };
  }
  if (layout.blend) target.blend = layout.blend;
  return device.createRenderPipelineAsync({
    label,
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'vert',
      buffers: [{ arrayStride: attributes.length * 16, stepMode: 'instance', attributes }],
    },
    fragment: { module, entryPoint: 'frag', targets: [target] },
    primitive: { topology: 'triangle-strip' },
  });
}
