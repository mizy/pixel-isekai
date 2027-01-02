import type { LineCue } from '../data';
import { createLinePicker } from './lines';
export type Speech = Readonly<{ actor: string; text: string; serial: number; kind: 'talk' | 'shout' | 'thought' }>;
export function createSpeech() {
  const picker = createLinePicker();
  const active = new Map<string, { line: Speech; until: number }>();
  const listeners = new Set<(line: Speech, started: boolean) => void>();
  let clock = 0,
    serial = 0,
    generation = -1;
  const encounters = new Map<string, Map<string, { cue: LineCue; until: number }>>();
  const calls = new Map<string, number>();
  let nextCall = 0;
  function remember(actor: string, peer: string, outcome: 'completed' | 'interrupted' | 'refused') {
    const record = (a: string, b: string, cue: LineCue) => {
      const history = encounters.get(a) ?? new Map<string, { cue: LineCue; until: number }>();
      history.delete(b);
      history.set(b, { cue, until: clock + 180 });
      if (history.size > 8) history.delete(history.keys().next().value!);
      encounters.set(a, history);
    };
    if (outcome === 'refused') {
      record(actor, peer, 'busyBefore');
      record(peer, actor, 'freeNow');
    } else record(actor, peer, outcome === 'completed' ? 'again' : 'resume');
  }
  function recall(actor: string, peer: string, reply = false): readonly LineCue[] {
    const entry = encounters.get(actor)?.get(peer);
    if (!entry || entry.until <= clock) return [];
    if (entry.cue === 'again') return [reply ? 'againReply' : 'again'];
    return reply === (entry.cue === 'freeNow') ? [entry.cue] : [];
  }
  function ambient(actor: string) {
    if (clock < nextCall || active.size || clock < (calls.get(actor) ?? 0)) return false;
    calls.set(actor, clock + 24);
    nextCall = clock + 5;
    return true;
  }
  function reset() {
    clear();
    encounters.clear();
    calls.clear();
    nextCall = clock + 4;
    picker.reset();
  }
  function on(fn: (line: Speech, started: boolean) => void) {
    listeners.add(fn);
    return () => off(fn);
  }
  function off(fn: (line: Speech, started: boolean) => void) {
    listeners.delete(fn);
  }
  function stop(actor: string) {
    const old = active.get(actor);
    if (!old) return;
    active.delete(actor);
    for (const fn of listeners) fn(old.line, false);
  }
  function clear() {
    for (const id of [...active.keys()]) stop(id);
  }
  function advance(dt: number, scene: number) {
    if (scene !== generation) {
      reset();
      generation = scene;
    }
    if (dt > 0 && Number.isFinite(dt)) clock += dt;
    for (const [id, item] of active) if (item.until <= clock) stop(id);
  }
  function say(actor: string, text: string, kind: Speech['kind'] = 'talk', duration = 3) {
    if (!actor || !text.trim() || !Number.isFinite(duration) || duration <= 0) return;
    stop(actor);
    const line = Object.freeze({ actor, text, kind, serial: ++serial });
    active.set(actor, { line, until: clock + duration });
    for (const fn of listeners) fn(line, true);
    return line;
  }
  function read(scene: number) {
    return Object.freeze(scene === generation ? Array.from(active.values(), (v) => v.line) : []);
  }
  return Object.freeze({
    pick: picker.pick,
    remember,
    recall,
    ambient,
    reset,
    on,
    off,
    clear,
    stop,
    advance,
    say,
    read,
    dispose() {
      reset();
      listeners.clear();
    },
  });
}
