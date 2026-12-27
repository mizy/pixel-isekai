import { INK_CAPTURE_COST, POI_BY_ID, STRONGHOLD_BY_ID, FOREST_TRAVELER_ID, forestTravelerPresentation, type ForestTravelerOutcome, type StrongholdId } from '../../data';

export type PromptFacts = Readonly<{
  point: Readonly<{ id: string; kind: string; label: string; strongholdId?: StrongholdId }>;
  touch: boolean;
  forestTraveler?: ForestTravelerOutcome;
  side: string;
  recapture: boolean;
  canFinishFinale: boolean;
  captured: boolean;
  guards: (id: StrongholdId) => number;
  ink: number;
}>;

export function playerPrompt(facts: PromptFacts): string {
  const it = facts.point;
  const tag = facts.touch ? '' : '[E] ';
  if (it.kind === 'npc') return `${tag}与 ${it.label} 交谈`;
  if (it.kind === 'herb') return `${tag}采集 ${it.label}`;
  if (it.kind === 'anchor' && it.strongholdId) {
    const id = it.strongholdId;
    const def = STRONGHOLD_BY_ID[id];
    if (!facts.recapture) return `${tag}调查 墨锚·${def.name}`;
    if (facts.captured) return `${tag}查看墨锚 · ${def.name}`;
    const guards = facts.guards(id);
    if (guards > 0) return `${tag}墨锚·${def.name}（守卫 ${guards}）`;
    return `${tag}落墨定稿·${def.name}（墨 ${facts.ink}/${INK_CAPTURE_COST}）`;
  }
  if (facts.canFinishFinale && it.kind === 'object' && (it.id === 'edge_rift_w' || it.id === 'edge_rift_n'))
    return tag + '开始终章 · 第 0 笔';
  if (it.id === 'pond' && facts.side === 'shore') return tag + '寻找小芦的名钉';
  if (it.id === 'poi_' + FOREST_TRAVELER_ID && facts.forestTraveler) {
    const scene = forestTravelerPresentation(facts.forestTraveler);
    return `${tag}${scene.verb} ${scene.name}`;
  }
  if (it.id.startsWith('poi_')) {
    const def = POI_BY_ID[it.id.slice(4)];
    return `${tag}${def?.verb ?? '调查'} ${it.label}`;
  }
  return `${tag}调查 ${it.label}`;
}
