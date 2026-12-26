export interface FireflyFrame {
  readonly time: number;
  readonly night: number;
  readonly rain?: boolean;
  readonly count: number;
  readonly viewW: number;
  readonly viewH: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export const fireflyShader = `
struct Output { @builtin(position) position: vec4f, @location(0) color: vec4f }
@vertex fn vert(@builtin(vertex_index) vertex: u32,
                @location(0) rect: vec4f, @location(1) color: vec4f) -> Output {
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u));
  return Output(vec4f(rect.xy + corner * rect.zw, 0., 1.), color);
}
@fragment fn frag(input: Output) -> @location(0) vec4f { return input.color; }
`;

export function createFireflyDraw(submit: (data: Float32Array<ArrayBuffer>, count: number, rain: boolean) => void | false) {
  const data = new Float32Array(12);
  const words = new Uint32Array(data.buffer);
  let failed = false;
  return (frame: FireflyFrame) => {
    if (failed || !Number.isInteger(frame.count) || frame.count <= 0 || frame.count > (frame.rain ? 256 : 64)) return false;
    data[0] = frame.viewW;
    data[1] = frame.viewH;
    data[2] = frame.time;
    data[3] = frame.night;
    data[4] = frame.scaleX;
    data[5] = frame.scaleY;
    data[6] = frame.offsetX;
    data[7] = frame.offsetY;
    words[8] = frame.count;
    try {
      return submit(data, frame.count, !!frame.rain) !== false;
    } catch {
      failed = true;
      return false;
    }
  };
}
