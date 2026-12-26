import { createWorkerHandler } from '../../src/compute/index.ts';
self.onmessage = createWorkerHandler(
  {
    tick(input) {
      const column = new Uint32Array(input);
      for (let i = 0; i < column.length; i++) column[i]++;
      return input;
    },
  },
  (message, transfer) => self.postMessage(message, transfer),
);
