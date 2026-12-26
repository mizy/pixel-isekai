import assert from 'node:assert/strict';

// Adapters must exercise production public APIs. Scenarios describe observable outcomes.
export const contracts = {
  combat: {
    hit: {accepted:true, notifications:1, hpAtNotification:90, finalHp:90},
    rejected: {accepted:false, notifications:0, finalHp:100},
    duplicate: {notifications:1, finalHp:90},
    cancelled: {notifications:0, finalHp:100},
    isolated: {otherSceneNotifications:0, otherSceneHp:100},
    unsubscribe: {afterOff:0, afterDispose:0, afterReenter:1},
    compatibility: {onFireHit:1, afterOffFireHit:0},
    noSubscribers: {finalHp:90},
    publicEvents: {canPublish:false, canMutateOwner:false},
  },
  memory: {
    reuse: {staleAccepted:false, otherPoolAccepted:false, doubleFree:false, replacementValid:true},
    reset: {oldHandleValid:false, otherArenaValid:true},
    exhaustion: {overwroteLiveSlot:false, reported:true},
    inFlight: {reusedBeforeCompletion:false, reusableAfterCompletion:true},
    layout: {aligned:true, overlaps:false, boundsChecked:true},
  },
  compute: {
    cancelled: {commits:0, outstandingLeases:0},
    late: {cpuFallbacks:1, commits:1},
    overflow: {cpuFallbacks:1, missedHits:0},
    deviceLost: {staleCommits:0, commits:1},
    resident: {particleReadbackBytes:0, fullUploadsAfterInit:0},
    dirtyRanges: {preservedNewWrites:true, adjacentRangesMerged:true},
    dependencyCycle: {rejected:true, submitted:0},
  },
  application: {
    fullInventory: {coinsSpent:0, materialsSpent:0, rewardsClaimed:0},
    duplicateReward: {grants:1, persistedGrants:1},
    pause: {worldSteps:0, attacks:0},
    presentationOff: {sameDamage:true, sameDrops:true, sameQuestProgress:true},
    multiStep: {castCount:1, snapshotsDuringCommit:0},
  },
};

export async function verify(name, run) {
  for (const [scenario, expected] of Object.entries(contracts[name])) {
    assert.deepEqual(await run(scenario),expected,name+'/'+scenario);
  }
}
