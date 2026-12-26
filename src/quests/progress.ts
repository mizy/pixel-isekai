import type { MonsterRole } from '../data';
import { advanceToEpilogue, ST } from '../story';

function initialQuest() {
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

  function restore(snapshot: QuestSnapshot) {
    if (snapshot === state) return;
    for (const key of Object.keys(state)) {
      if (!Object.hasOwn(snapshot, key)) Reflect.deleteProperty(state, key);
    }
    Object.assign(state, snapshot);
  }

  return {
    read: (): QuestSnapshot => Object.freeze({ ...state }),
    restore,
    reset: () => restore(initialQuest()),
    register: () => advance(ST.WAKE, ST.GEAR),
    startClear() {
      if (!advance(ST.REPORT, ST.CLEAR)) return false;
      state.kills = 0;
      return true;
    },
    investigateDoor: () => advance(ST.DUNGEON_DOOR, ST.AILA),
    acceptAnchors: () => advance(ST.AILA, ST.ANCHORS),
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
