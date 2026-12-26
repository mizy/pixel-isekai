import { createWorkerHandler } from '../../../compute';
import { proximity } from './proximity';

const handle = createWorkerHandler({ proximity }, (message, transfers) => {
  globalThis.postMessage(message, { transfer: transfers });
});
globalThis.addEventListener('message', handle);
