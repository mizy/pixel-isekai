import { INTERIOR_ART_LAYOUTS } from '../../world';
import { townWeather, type InteriorId, type LineCue } from '../../data';
import type { LifeFact } from '../../characters';
import type { PlayState } from './state';
import type { createResidentSense } from './residentSense';

type Session = Pick<PlayState, 'life' | 'speech' | 'day' | 'hours' | 'npcs' | 'world' | 'sceneGeneration'>;
export function advanceLife(s: Session, sense: ReturnType<typeof createResidentSense>, dt: number) {
  if (!s.life) return;
  const generation = s.sceneGeneration();
  s.speech.advance(dt, generation);
  express(
    s,
    s.life.step(
      s.npcs,
      dt,
      {
        day: s.day,
        hour: s.hours,
        blocked: s.world.circleBlocked,
        danger: sense.danger,
      },
      generation,
    ),
  );
}
type Speaker = Pick<Session, 'life' | 'speech' | 'day' | 'hours' | 'sceneGeneration'>;
export function advanceIndoorLife(s: Speaker, id: InteriorId, dt: number) {
  const scene = s.sceneGeneration();
  s.speech.advance(dt, scene);
  const actors = Object.entries(INTERIOR_ART_LAYOUTS[id].actors).map(([id, [x, y]]) => ({ id, x, y }));
  express(
    s,
    s.life.step(actors, dt, { day: s.day, hour: s.hours, blocked: () => false, danger: () => false }, scene),
  );
  for (const { id } of actors) {
    const activity = s.life.action(id);
    if (activity === 'wait' || activity === 'work') ambientLine(s, id, true);
  }
}
export function ambientLine(s: Speaker, id: string, indoor = false) {
  if (!s.speech.ambient(id)) return;
  const { rain, open } = townWeather(s.hours);
  const time: LineCue =
    s.hours < 6 || s.hours >= 20 ? 'night' : s.hours < 10 ? 'morning' : s.hours < 17 ? 'daylight' : 'dusk';
  const context: LineCue[] = indoor ? [] : [rain ? 'rain' : time, open ? 'open' : 'closed'];
  const line = s.speech.pick(id, 'idle', s.life?.profile(id), context);
  if (line) s.speech.say(id, line.text, 'talk', 2.4);
}
function express(s: Speaker, events: readonly LifeFact[]) {
  for (const fact of events) {
    const { id, action, result } = fact;
    if (action === 'chat' && fact.peer && result !== 'started') s.speech.remember(id, fact.peer, result);
    if (result === 'interrupted') {
      s.speech.stop(id);
      continue;
    }
    const actor = result === 'refused' ? fact.peer : id;
    if (!actor || (result !== 'refused' && result !== 'started')) continue;
    const cue = result === 'refused' ? 'refuse' : action === 'chat' ? (fact.reply ? 'reply' : 'greet') : action;
    if (cue === 'work' || cue === 'wait') continue;
    const context =
      action === 'chat' && result === 'started' && fact.peer ? s.speech.recall(actor, fact.peer, fact.reply) : [];
    const line = s.speech.pick(actor, cue, s.life.profile(actor), context);
    if (!line) continue;
    if (fact.reply && fact.peer) s.speech.stop(fact.peer);
    const kind = cue === 'safe' ? 'shout' : cue === 'eat' || cue === 'rest' ? 'thought' : 'talk';
    s.speech.say(actor, line.text, kind, action === 'chat' ? 2.5 : 3);
  }
}
