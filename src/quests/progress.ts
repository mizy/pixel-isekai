import { advanceQuest, normalizeQuest, type Branch, type QuestEvent, type QuestState } from './pond';
import { isValleyChoice, type ValleyChoice, type MonsterRole } from '../data';
import { advanceToEpilogue, ST } from '../story';

type QuestProgress = { stage:number; kills:number; herbsPicked:number; totalKills:number; edgeTouched:number; portalUsed:boolean; valleyChoice?:ValleyChoice };
export function dungeonSeal(stage: number, rewriteUnlocked: boolean) {
  if (stage === ST.ANCHORS || stage === ST.WATCH) return rewriteUnlocked ? 'paint' : 'study';
  return stage >= ST.DUNGEON ? 'open' : null;
}

function initialQuest(): QuestProgress {
  return { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };
}

export type QuestSnapshot = Readonly<ReturnType<typeof initialQuest>>;
type ProgressFacts = Readonly<{
  sword: boolean;
  outfit: boolean;
  fireLearned: boolean;
  captured: number;
  tidesDefended: number;
  bossDefeated: boolean;
}>;

function questCommands(state: ReturnType<typeof initialQuest>) {
  let side: QuestState = 'idle';
  let revision = 0;

  function advanceSide(event: Exclude<QuestEvent, Branch>) {
    const next = advanceQuest(side, event, state.stage);
    if (next === side || next === 'light' || next === 'stone') return false;
    side = next;
    revision++;
    return true;
  }

  function prepareSide(branch: Branch) {
    const before = revision;
    const valid = () => before === revision && side === 'forge'
      && (branch === 'light' || branch === 'stone')
      && advanceQuest(side, branch, state.stage) === branch;
    let applied: number | undefined;
    return {
      valid,
      apply() {
        if (!valid()) throw new Error('Invalid quest branch');
        side = branch;
        applied = ++revision;
      },
      rollback() {
        if (applied !== revision) return;
        side = 'forge';
        revision++;
      },
    };
  }

  function advance(from: number, to: number) {
    if (state.stage !== from) return false;
    state.stage = to;
    return true;
  }

  function reconcile(facts: ProgressFacts) {
    const reached: number[] = [];
    if (facts.sword && facts.outfit && facts.fireLearned && advance(ST.GEAR, ST.REPORT))
      reached.push(ST.REPORT);
    if (facts.captured >= 2 && advance(ST.ANCHORS, ST.WATCH)) reached.push(ST.WATCH);
    if (facts.tidesDefended >= 1 && advance(ST.WATCH, ST.DUNGEON)) reached.push(ST.DUNGEON);
    if (facts.bossDefeated && advance(ST.DUNGEON, ST.FINALE)) reached.push(ST.FINALE);
    return reached;
  }

  function defeat(role: MonsterRole, inDungeon: boolean) {
    if (role === 'tide') return null;
    state.totalKills++;
    if (inDungeon || (role !== 'normal' && role !== 'guard') || state.stage !== ST.CLEAR) return null;
    state.kills++;
    if (state.kills >= 3) {
      state.stage = ST.DUNGEON_DOOR;
      return { kills: state.kills, reward: { coin: 20, ink: 10 } } as const;
    }
    return { kills: state.kills, reward: null } as const;
  }

  function restore(snapshot: QuestSnapshot, restoredSide: QuestState = side) {
    side = normalizeQuest(restoredSide, snapshot.stage);
    revision++;
    if (snapshot === state) return;
    for (const key of Object.keys(state)) {
      if (!Object.hasOwn(snapshot, key)) Reflect.deleteProperty(state, key);
    }
    Object.assign(state, snapshot);
  }

  return {
    read: (): QuestSnapshot => Object.freeze({ ...state }),
    readSide: (): QuestState => side,
    advanceSide,
    prepareSide,
    restore,
    reset: () => restore(initialQuest(), 'idle'),
    register: () => advance(ST.WAKE, ST.GEAR),
    startClear() {
      if (!advance(ST.REPORT, ST.CLEAR)) return false;
      state.kills = 0;
      return true;
    },
    investigateDoor: () => advance(ST.DUNGEON_DOOR, ST.AILA),
    acceptAnchors: () => advance(ST.AILA, ST.ANCHORS),
    paintSeal(rewriteUnlocked: boolean) {
      if (dungeonSeal(state.stage, rewriteUnlocked) !== 'paint') return false;
      return advance(state.stage, ST.DUNGEON);
    },
    finishDungeon() {
      state.stage = ST.FINALE;
    },
    enterEpilogue() {
      const next = advanceToEpilogue(state.stage);
      if (next) state.stage = next.stage;
      return next;
    },
    usePortal() {
      state.portalUsed = true;
    },
    canChooseValley(choice:ValleyChoice) {
      return state.stage===ST.EPILOGUE && state.portalUsed && state.valleyChoice===undefined && isValleyChoice(choice);
    },
    chooseValley(choice:ValleyChoice) {
      if(state.stage!==ST.EPILOGUE || !state.portalUsed || state.valleyChoice!==undefined || !isValleyChoice(choice))return false;
      state.valleyChoice=choice;
      return true;
    },
    touchEdge() {
      state.edgeTouched++;
    },
    gatherHerbs(amount: number) {
      state.herbsPicked += amount;
    },
    defeat,
    reconcile,
  };
}

export function createQuests() {
  return questCommands(initialQuest());
}

// 独立调试局，不接受已有实例。允许测试保留缺字段或非法值。
export function createQuestFixture() {
  const quest = initialQuest();
  const quests = questCommands(quest);
  return { quest, quests };
}
