import { load } from './load.mjs';
const { createScheduler, submitBatch, submitParticles, createUploadPlan } = await load('compute');
export async function run(scenario) {
  if (scenario === 'dependencyCycle') {
    let submitted = 0,
      rejected = false;
    const submit = () => submitted++;
    try {
      submitBatch([
        { id: 'ok', after: [], submit },
        { id: 'a', after: ['b'], submit },
        { id: 'b', after: ['a'], submit },
      ]);
    } catch (e) {
      rejected = e.message.includes('Invalid dependency');
    }
    return { rejected, submitted };
  }
  if (scenario === 'resident') {
    const uploads = createUploadPlan(3200000, true);
    const log = [];
    const pass = {
      uploadParameters: () => log.push(['write', 16]),
      dispatchWorkgroups: (n) => log.push(['compute', n]),
      drawInstances: (n) => log.push(['draw', n]),
      readback: (n) => log.push(['readback', n]),
    };
    for (let frame = 0; frame < 3; frame++) {
      uploads.flush((_, n) => log.push(['write', n]));
      submitParticles(pass, 100000, 64);
    }
    if (log.filter(([kind, n]) => kind === 'compute' && n === 1563).length !== 3)
      throw Error('Missing dispatch');
    return {
      particleReadbackBytes: log.reduce((n, [op, size]) => (op === 'readback' ? n + size : n), 0),
      fullUploadsAfterInit: log.filter(([op, size]) => op === 'write' && size === 3200000).length,
    };
  }
  if (scenario === 'dirtyRanges') {
    const uploads = createUploadPlan(128, false);
    uploads.flush(() => {});
    uploads.mark(0, 8);
    uploads.mark(8, 16);
    const a = [],
      b = [];
    uploads.flush((start, n) => {
      a.push([start, n]);
      uploads.mark(4, 8);
    });
    uploads.flush((start, n) => b.push([start, n]));
    return {
      preservedNewWrites: JSON.stringify(b) === '[[4,4]]',
      adjacentRangesMerged: JSON.stringify(a) === '[[0,16]]',
    };
  }
  const scheduler = createScheduler();
  const results = [];
  let cpuFallbacks = 0,
    outstandingLeases = 1;
  const ticket = scheduler.dispatch({
    deadline: 1,
    cpu: () => {
      cpuFallbacks++;
      return [1, 2];
    },
    commit: (ids) => results.push(ids),
    release: () => outstandingLeases--,
  });
  try {
    if (scenario === 'cancelled') ticket.cancel();
    if (scenario === 'deviceLost') scheduler.deviceLost();
    if (scenario === 'overflow') ticket.resolve([1], true);
    scheduler.advance(1);
    ticket.resolve([99]);
    scheduler.advance(2);
    const commits = results.length;
    switch (scenario) {
      case 'cancelled':
        return { commits, outstandingLeases };
      case 'deviceLost':
        return { staleCommits: results.filter((ids) => ids.includes(99)).length, commits };
      case 'overflow':
        return { cpuFallbacks, missedHits: [1, 2].filter((id) => !results.flat().includes(id)).length };
      case 'late':
        return { cpuFallbacks, commits };
      default:
        throw Error(scenario);
    }
  } finally {
    scheduler.dispose();
  }
}
