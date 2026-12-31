// Declarative side-quest steps. State is owned by the caller. No award is issued by a preview.
export type SideStep = Readonly<{
  id: string;
  text: string;
  actor?: string;
  motion?: string;
  next: Readonly<Record<string, string>>;
  complete?: boolean;
}>;
export type SideRoute = Readonly<{ start: string; minStage: number; steps: readonly SideStep[] }>;

export function sideRoute(route: SideRoute) {
  const valid = (id: string) =>
    typeof id === 'string' && /^[a-z][a-z0-9_-]*$/i.test(id) && !Object.hasOwn(Object.prototype, id);
  if (!Number.isSafeInteger(route.minStage) || route.minStage < 0 || !Array.isArray(route.steps))
    throw Error('支线起点无效');
  const byId = new Map<string, SideStep>();
  for (const s of route.steps) {
    if (
      !valid(s.id) ||
      byId.has(s.id) ||
      typeof s.text !== 'string' ||
      !s.text.trim() ||
      !s.next ||
      typeof s.next !== 'object' ||
      Array.isArray(s.next) ||
      (s.complete !== undefined && typeof s.complete !== 'boolean') ||
      Boolean(s.complete) !== (Object.keys(s.next).length === 0) ||
      Object.keys(s.next).some((k) => !valid(k))
    )
      throw Error('支线节点无效 ' + s.id);
    byId.set(s.id, Object.freeze({ ...s, next: Object.freeze({ ...s.next }) }));
  }
  const start = route.start,
    minStage = route.minStage;
  function step(id: string) {
    const s = byId.get(id);
    if (!s) throw Error('未知支线节点 ' + id);
    return s;
  }
  const open = new Set([start]),
    exits = new Set<string>();
  for (const id of open) {
    const s = step(id);
    if (s.complete) exits.add(id);
    for (const to of Object.values(s.next)) open.add(to);
  }
  if (open.size !== byId.size) throw Error('存在不可达支线节点');
  for (const end of exits) for (const [id, s] of byId) if (Object.values(s.next).includes(end)) exits.add(id);
  if (exits.size !== byId.size) throw Error('存在无法完成的支线节点');
  function advance(id: string, event: string, stage: number) {
    const from = step(id);
    const accepted = Number.isSafeInteger(stage) && stage >= minStage && Object.hasOwn(from.next, event);
    const to = accepted ? step(from.next[event]) : from;
    return { id: to.id, accepted, completed: accepted && !!to.complete };
  }
  return Object.freeze({ start, minStage, step, advance });
}
