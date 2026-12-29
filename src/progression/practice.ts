import { PRACTICE_LIMIT, PRACTICE_WINDOW, type PracticeSample, type PracticeHistory } from '../data';

type Channel = 'weapon'|'spell'|'defense';
export type PracticeAction = Readonly<{channel:Channel; weight:number}>;
export function practiceAction(channel:Channel, duration=0.6):PracticeAction {
  return Object.freeze({channel,weight:Math.min(6,Math.max(1,Math.round(duration*10)))});
}

// Action identity is local to this player. A shared swing, volley or sustained
// shield may contact many enemies and still counts once, even across two kills.
export function createPractice() {
  let shots=new WeakMap<object,PracticeAction>();
  const spent=new WeakSet<PracticeAction>();
  type Key='shield'|'barrier'|'starlight'|'gust';
  const active=new Map<Key,PracticeAction>();
  let dodge:PracticeAction|undefined;
  let elapsed=0, previous=0, duration=0;
  let current=[0,0,0];
  function credit(action?:PracticeAction) {
    if (!action || spent.has(action) || !Number.isInteger(action.weight) || action.weight<1 || action.weight>6) return false;
    const index=['weapon','spell','defense'].indexOf(action.channel);
    if (index<0) return false;
    spent.add(action);
    current[index]=Math.min(PRACTICE_LIMIT,current[index]+action.weight);
    return true;
  }
  function prepare(history:PracticeHistory) {
    const [weapon,spell,defense]=current;
    if (!weapon&&!spell&&!defense) return history;
    const sample:PracticeSample=Object.freeze([weapon,spell,defense]);
    return Object.freeze({
      from:history.from,
      encounters:Math.min(1e9,history.encounters+1),
      recent:Object.freeze([...history.recent.slice(1-PRACTICE_WINDOW),sample]),
    });
  }
  return Object.freeze({
    credit,
    group(batch:readonly object[],action:PracticeAction) {for(const shot of batch) shots.set(shot,action);},
    shot:(shot:object)=>shots.get(shot),
    begin(key:Key,action:PracticeAction) {active.set(key,action);},
    dodge(invulnerable:number,seconds:number) {
      dodge=practiceAction('defense');
      elapsed=0; previous=invulnerable; duration=seconds;
    },
    advance(dt:number) {if(dodge && (elapsed+=dt)>=duration) dodge=undefined;},
    evade() {if(dodge && elapsed>=previous) credit(dodge);},
    action:(key:Key)=>active.get(key),
    pending:()=>Object.freeze([...current]),
    prepare,
    settle(){current=[0,0,0];},
    clear(){
      current=[0,0,0];
      active.clear();
      shots=new WeakMap();
      dodge=undefined;
    },
  });
}
