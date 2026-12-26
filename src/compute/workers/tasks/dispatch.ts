import { request, success, failure } from '../transport/messages';
type Request = ReturnType<typeof request>;
type Response = ReturnType<typeof success> | ReturnType<typeof failure>;

type Kernel = (input: ArrayBuffer) => ArrayBuffer;
export function createWorkerHandler(
  kernels: Readonly<Record<string, Kernel>>,
  send: (message: Response, transfer: ArrayBuffer[]) => void,
) {
  return ({ data }: MessageEvent<Request>) => {
    const { id, kernel, input } = data;
    try {
      if (!Object.hasOwn(kernels, kernel)) throw new Error('Unknown kernel: ' + kernel);
      const output = kernels[kernel](input);
      if (!(output instanceof ArrayBuffer)) throw new TypeError('Expected transferable output');
      send(success(id, output), [output]);
    } catch (e) {
      send(failure(id, String(e)), []);
    }
  };
}
