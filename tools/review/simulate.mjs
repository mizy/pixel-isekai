import { withAdventure } from '../../scripts/simulation/adventure.mjs';
import { data } from '../../scripts/simulation/rules.mjs';

export function run({ text, cue }, steps) {
  return withAdventure(
    text,
    99173,
    (trial) => {
      let state = trial.read(),
        tick = 0,
        previous;
      const trace = [];
      function record() {
        const { mode, checkpoint, sceneSeconds, quest, pages, line, speaker, actors, items, area } = state;
        const point = {
          tick,
          mode,
          area,
          checkpoint,
          sceneSeconds,
          speaker,
          stage: quest.stage,
          bridge: pages.includes('wet_bridge') || pages.includes('bridge'),
          line,
          x: actors.hero.x,
          y: actors.hero.y,
          coin: items.coin,
        };
        if (previous !== tick) trace.push(point);
        previous = tick;
      }
      function advance(input) {
        if (++tick > 180 * data.SIMULATION_HZ) throw Error('单次验收最多模拟 180 秒');
        const before = state;
        state = trial.advance(input);
        if (
          before.checkpoint !== state.checkpoint ||
          before.mode !== state.mode ||
          before.line !== state.line ||
          before.quest.stage !== state.quest.stage
        )
          record();
      }
      function key(name, n = 1) {
        advance({ down: [name] });
        for (let i = 1; i < n; i++) advance();
        advance({ up: [name] });
      }
      record();
      for (const step of steps) {
        if (step === 'auto') {
          let following = false;
          while (state.mode === 'prologue' || state.mode === 'dialogue') {
            if (state.checkpoint === 'bridge' || (state.checkpoint === 'escort' && !following)) {
              following = state.checkpoint === 'escort';
              key('e');
            } else if (state.mode === 'dialogue' || (state.checkpoint === 'explore' && state.line)) key('e');
            else if (state.checkpoint === 'explore') break;
            else advance();
          }
        } else if (/^\d+$/.test(step)) {
          for (let i = 0; i < Number(step); i++) advance();
        } else {
          const match =
            /^(e|enter|space|escape|[wasdjklu]|arrowup|arrowdown|arrowleft|arrowright)(?::([1-9]\d*))?$/.exec(
              step,
            );
          if (!match) throw Error('未知输入 ' + step);
          key(match[1], Number(match[2] ?? 1));
        }
        record();
      }
      return trace;
    },
    cue,
  );
}
