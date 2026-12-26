import { request, success, failure } from '../transport/messages';
type Request = ReturnType<typeof request>;
type Response = ReturnType<typeof success> | ReturnType<typeof failure>;

type Job = {
  request: Request;
  deadline: number;
  signal?: AbortSignal;
  resolve: (buffer: ArrayBuffer) => void;
  reject: (error: unknown) => void;
  cancel: () => void;
};
type Slot = { worker: Worker; job?: Job };

// The worker owns its transferred copy. No arena page or gameplay state is shared.
export function createWorkerPool(spawn: () => Worker, concurrency: number, queueLimit: number) {
  if (
    !Number.isSafeInteger(concurrency) ||
    concurrency < 1 ||
    !Number.isSafeInteger(queueLimit) ||
    queueLimit < 0
  )
    throw new RangeError('Invalid worker capacity');
  let closed = false;
  let sequence = 0;
  let step = -1;
  const slots: Slot[] = [];
  const queue: Job[] = [];

  function finish(slot: Slot, answer: Response) {
    const job = slot.job;
    if (!job || answer.id !== job.request.id || closed) return;
    slot.job = undefined;
    job.signal?.removeEventListener('abort', job.cancel);
    if ('error' in answer) job.reject(new Error(answer.error));
    else if (answer.output instanceof ArrayBuffer) job.resolve(answer.output);
    else job.reject(new TypeError('Invalid worker result'));
    pump();
  }
  function pump() {
    for (const slot of slots) {
      if (slot.job || !queue.length || closed) continue;
      const job = queue.shift()!;
      slot.job = job;
      try {
        slot.worker.postMessage(job.request, [job.request.input]);
      } catch (error) {
        finish(slot, failure(job.request.id, String(error)));
      }
    }
  }

  function dispose(reason: unknown = new Error('Worker pool disposed')) {
    if (closed) return;
    closed = true;
    for (const slot of slots) {
      slot.worker.terminate();
      if (slot.job) queue.push(slot.job);
      slot.job = undefined;
    }
    slots.length = 0;
    for (const job of queue) {
      job.signal?.removeEventListener('abort', job.cancel);
      job.reject(reason);
    }
    queue.length = 0;
  }

  try {
    for (let i = 0; i < concurrency; i++) {
      const slot: Slot = { worker: spawn() };
      slots.push(slot);
      slot.worker.onmessage = (e: MessageEvent<Response>) => finish(slot, e.data);
      slot.worker.onerror = (e) => {
        e.preventDefault();
        dispose(new Error(e.message));
      };
      slot.worker.onmessageerror = () => dispose(new Error('Worker message could not be decoded'));
    }
  } catch (e) {
    dispose(e);
    throw e;
  }

  // Only the simulation advances deadlines. A timed-out slot remains occupied
  // until the reply actually arrives, but its promise can no longer publish.
  function advance(tick: number) {
    if (closed || !Number.isSafeInteger(tick) || tick <= step) return;
    step = tick;
    function expire(job: Job) {
      job.signal?.removeEventListener('abort', job.cancel);
      job.deadline = Infinity;
      job.reject(new Error('Worker deadline expired'));
    }
    for (let i = queue.length - 1; i >= 0; i--)
      if (queue[i].deadline <= step) expire(queue.splice(i, 1)[0]);
    for (const slot of slots) if (slot.job && slot.job.deadline <= step) expire(slot.job);
    pump();
  }
  function run(kernel: string, input: ArrayBufferView, signal?: AbortSignal, deadline = Infinity): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      if (closed) throw new Error('Worker pool disposed');
      if (deadline !== Infinity && (!Number.isSafeInteger(deadline) || deadline <= step))
        throw new Error('Worker deadline expired');
      if (signal?.aborted) throw signal.reason;
      if (queue.length >= queueLimit && slots.every((s) => s.job)) throw new Error('Worker queue full');
      const copy = new Uint8Array(input.byteLength);
      copy.set(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
      const job: Job = {
        request: request(++sequence, kernel, copy.buffer),
        deadline, signal,
        resolve,
        reject,
        cancel() {
          const i = queue.indexOf(job);
          if (i >= 0) queue.splice(i, 1);
          // A running worker may still complete. Its rejected promise cannot commit a result.
          reject(signal?.reason);
        },
      };
      signal?.addEventListener('abort', job.cancel, { once: true });
      const later = queue.findIndex(entry => entry.deadline > deadline);
      if (later < 0) queue.push(job);
      else queue.splice(later, 0, job);
      pump();
    });
  }
  return Object.freeze({ run, advance, dispose });
}
