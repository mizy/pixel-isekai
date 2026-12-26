// Instrument the public GPU API, including cached PSOs. Compilation alone is not a successful draw.
export function observeLights() {
  if (!globalThis.GPUDevice) return;
  window.battleDraws = 0;
  const shaders = new WeakMap(),
    pipelines = new WeakMap(),
    active = new WeakMap();
  const submitted = (window.lightPasses = {
    light: 0, ambient: 0, downsample: 0, horizontal: 0, vertical: 0, bloom: 0,
  });
  const compile = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (desc) {
    const shader = compile.call(this, desc);
    const text = desc.code;
    const kind = text.includes('inVertex.light')
      ? 'light'
      : text.includes('fn emission(')
        ? 'downsample'
        : text.includes('stepUV')
          ? text.includes('vec2f(1., 0.)')
            ? 'horizontal'
            : 'vertical'
          : text.includes('ambient.shade')
            ? 'ambient'
            : text.includes('base.rgb + light.rgb')
              ? 'bloom'
              : undefined;
    if (kind) shaders.set(shader, kind);
    return shader;
  };
  for (const key of ['createRenderPipeline', 'createRenderPipelineAsync']) {
    const make = GPUDevice.prototype[key];
    GPUDevice.prototype[key] = function (desc) {
      const result = make.call(this, desc);
      const kind = desc.label === 'Battle particles' ? 'battle' : shaders.get(desc.fragment?.module);
      if (!kind) return result;
      function register(pipeline) {
        pipelines.set(pipeline, kind);
        return pipeline;
      }
      return key.endsWith('Async') ? result.then(register) : register(result);
    };
  }
  const proto = GPURenderPassEncoder.prototype;
  const set = proto.setPipeline;
  proto.setPipeline = function (pipeline) {
    set.call(this, pipeline);
    active.set(this, pipelines.get(pipeline));
  };
  for (const key of ['draw', 'drawIndexed']) {
    const draw = proto[key];
    proto[key] = function (...args) {
      const kind = active.get(this);
      const result = draw.apply(this, args);
      if (kind === 'battle' && args[1] > 0) window.battleDraws++;
      else if (kind && args[0] > 0) submitted[kind] = (submitted[kind] ?? 0) + 1;
      return result;
    };
  }
}
