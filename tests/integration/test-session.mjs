import { after } from 'node:test';
import { load } from './load.mjs';

const { createSession } = await load('application');

// Use production stream, clock and snapshot semantics in isolated state tests.
export function testSession() {
  const runtime = createSession(99173, 1024 * 1024);
  after(() => runtime.dispose());
  return runtime;
}
