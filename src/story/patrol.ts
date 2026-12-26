import { ST, STRONGHOLDS } from '../data';

export type AnchorPatrolFacts = Readonly<{
  stage: number;
  epilogue: boolean;
  rewarded: boolean;
  captured: number;
}>;

/** A voluntary chapter-one follow-up; never claims rewards or leads to an unmade next page. */
export function anchorPatrolStatus(facts: AnchorPatrolFacts): 'locked' | 'active' | 'ready' | 'rewarded' {
  if (facts.stage !== ST.EPILOGUE || !facts.epilogue) return 'locked';
  if (facts.rewarded) return 'rewarded';
  return facts.captured === STRONGHOLDS.length ? 'ready' : 'active';
}
