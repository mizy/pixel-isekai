import assert from 'node:assert/strict';

// Inspect the descriptors submitted by the public factories before native compilation.
async function capture(factory, ...bindings) {
  const stop = new Error('pipeline captured');
  let pipeline;
  const device = {
    limits: { maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256 },
    createShaderModule: descriptor => descriptor,
    async createComputePipelineAsync({ compute }) {
      pipeline = compute;
      throw stop;
    },
  };
  await assert.rejects(factory(device, ...bindings), error => error === stop);
  const { module: { code }, entryPoint, constants } = pipeline;
  assert.equal(entryPoint, 'main');
  assert(Number.isInteger(constants.width) && constants.width > 0 && constants.width <= 256);
  return code;
}

export function validateShader(code, expected) {
  assert.doesNotMatch(code, /undefined|NaN|Infinity|\$\{/);
  const compact = code.replace(/\s+/g, '');
  assert(compact.includes('overridewidth:u32;'));
  assert(compact.includes('@compute@workgroup_size(width)fnmain('));
  const bindings = [...compact.matchAll(/@group\(0\)@binding\((\d+)\)var<([^>]+)>(\w+):([^;]+);/g)];
  assert.equal((compact.match(/@binding\(/g) ?? []).length, expected.length, 'WGSL binding count');
  assert.deepEqual(bindings.map(([, index, access, name, type]) => [Number(index), access, name, type]),
    expected.map(([access, name, type], index) => [index, access, name, type]), 'WGSL layout');
  const stack = [];
  for (const token of compact.match(/[{}()[\]]/g) ?? []) {
    if ('{(['.includes(token)) stack.push(token);
    else assert.equal(stack.pop(), '{(['['})]'.indexOf(token)], 'WGSL delimiters');
  }
  assert.equal(stack.length, 0, 'WGSL delimiters');
  return compact;
}

export async function validateShaders({ combat, effects, data }) {
  const usage = Object.getOwnPropertyDescriptor(globalThis, 'GPUBufferUsage');
  if (!usage) globalThis.GPUBufferUsage = { STORAGE: 128 };
  try {
    const shots = 7, targets = 33;
    const words = shots * Math.ceil(targets / 32);
    const bytes = words * Uint32Array.BYTES_PER_ELEMENT;
    assert.deepEqual(combat.candidateLayout(shots, targets), { columns: 2, words, bytes });
    const buffers = [shots * 16, targets * 16, bytes].map(size => ({
      buffer: { size, usage: globalThis.GPUBufferUsage.STORAGE },
    }));
    validateShader(await capture(combat.createCandidateKernel, ...buffers), [
      ['storage,read', 'shots', 'array<vec4f>'],
      ['storage,read', 'actors', 'array<vec4f>'],
      ['storage,read_write', 'masks', 'array<u32>'],
    ]);
    const view = ['uniform', 'view', 'View'];
    const sparks = validateShader(await capture(effects.createSparkKernel, []), [
      view, ['storage,read', 'origins', 'array<vec4f>'], ['storage,read_write', 'particles', 'array<vec4f>'],
    ]);
    assert(sparks.includes('structView{camera:vec2f,size:vec2f,time:f32,count:u32,pad:vec2f}'), 'spark uniforms');
    assert(Number.isSafeInteger(data.IMPACT_SPARKS.perImpact) && data.IMPACT_SPARKS.perImpact > 0);
    assert(sparks.includes('origins[i/' + data.IMPACT_SPARKS.perImpact + 'u]'), 'spark grouping');
    const flies = validateShader(await capture(effects.createFireflyKernel, []), [
      view, ['storage,read_write', 'particles', 'array<Instance>'],
    ]);
    assert(flies.includes('structInstance{rect:vec4f,color:vec4f}'), 'firefly instances');
    assert(flies.includes('structView{size:vec2f,time:f32,night:f32,scale:vec2f,offset:vec2f,count:u32,}'),
      'firefly uniforms');
  } finally {
    if (!usage) delete globalThis.GPUBufferUsage;
  }
}
