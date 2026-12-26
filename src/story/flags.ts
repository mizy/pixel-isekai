export function freshFlags() {
  return {
    firstKill: false,
    firstRespawnSeen: false,
    firstDeathSeen: false,
    rewriteUnlocked: false,
    rewriteTried: false,
    bossDefeated: false,
    firstPageFinalized: false,
    endingSeen: false,
    epilogue: false,
    tidesDefended: 0,
    tidesFailed: 0,
    strongholdsLost: 0,
    swordBought: false,
    outfitBought: false,
    fireLearned: false,
  };
}

export type StorySnapshot = Readonly<ReturnType<typeof freshFlags>>;

function storyCommands(flags: ReturnType<typeof freshFlags>) {
  function first(key: 'firstKill' | 'firstDeathSeen' | 'firstRespawnSeen' | 'bossDefeated') {
    if (flags[key]) return false;
    flags[key] = true;
    return true;
  }

  function restore(snapshot: StorySnapshot) {
    if (snapshot === flags) return;
    for (const key of Object.keys(flags)) {
      if (!Object.hasOwn(snapshot, key)) Reflect.deleteProperty(flags, key);
    }
    Object.assign(flags, snapshot);
  }

  return {
    read: (): StorySnapshot => Object.freeze({ ...flags }),
    restore,
    reset: () => restore(freshFlags()),
    recordKill: () => first('firstKill'),
    recordDeath: () => first('firstDeathSeen'),
    recordRespawn: () => flags.firstKill && first('firstRespawnSeen'),
    defeatBoss: () => first('bossDefeated'),
    tryRewrite() {
      flags.rewriteTried = true;
    },
    unlockRewrite() {
      flags.rewriteUnlocked = true;
    },
    learnFire() {
      flags.fireLearned = true;
    },
    buySword() {
      flags.swordBought = true;
    },
    buyOutfit() {
      flags.outfitBought = true;
    },
    defendTide() {
      flags.tidesDefended++;
    },
    failTide() {
      flags.tidesFailed++;
    },
    loseStronghold() {
      flags.strongholdsLost++;
    },
    finalizePage() {
      flags.firstPageFinalized = true;
    },
    seeEnding() {
      flags.endingSeen = true;
      flags.firstPageFinalized = true;
    },
    enterEpilogue() {
      flags.epilogue = true;
    },
  };
}

export function createStory() {
  return storyCommands(freshFlags());
}

export function createStoryFixture() {
  const flags = freshFlags();
  return { flags, story: storyCommands(flags) };
}
