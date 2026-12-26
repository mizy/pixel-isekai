import { walkableRegions } from '../navigation/reachability';
import { createWorkerHandler } from '../../compute';
import { generateLandscape } from './landscape';

const handle = createWorkerHandler({ landscape: generateLandscape, walkableRegions }, (message, transfers) => {
  globalThis.postMessage(message, { transfer: transfers });
});
globalThis.addEventListener('message', handle);
