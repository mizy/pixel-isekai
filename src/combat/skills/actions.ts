import { heavyProfile, heavyPower, type WeaponId, type HeavyProfile, KICK_SECONDS } from '../../data';
import { weaponHistory } from './weaponHistory';
import type { Monster, Wielded } from '../../data';
import { stepGust } from './phases';
import type { planGust } from './strikes';

export const DODGE_SECONDS=0.15;
export const PARRY_SECONDS=0.2;
export const JUMP_SECONDS=0.78;
export const JUMP_RECOVERY_SECONDS=0.14;
/** 地面独立跳跃：原地起落，无位移、无全程无敌；空中按普攻才触发对应武器跳攻。 */
export type Jump = Readonly<{
  t: number;
  total: number;
  /** 跳跃中按过普攻一次：由普攻触发对应武器的跳攻 */
  attack: boolean;
  /** 跳攻落点（仅 attack 为 true 时有效） */
  tx: number;
  ty: number;
  dmg: number;
  radius: number;
  color: string;
  accent: string;
  kind?: 'jump_slash';
  volley?: Readonly<{x:number;y:number;angle:number}>;
  travelTime?: number;
  sx?: number;
  sy?: number;
}>;
type Dash = ReturnType<typeof planGust> & { color: string };

export function createBattleActions(enrollment: (monster: Monster) => object | null = m => m,
  equipped: () => Wielded | undefined = () => undefined,
) {
  const history = weaponHistory(() => closed ? undefined : equipped(), enrollment);
  let locked: object | null = null;
  let target: Monster | null = null;
  let remaining = 0, freeze = 0, hits = 0;
  type Hold=Readonly<{id:WeaponId;shield:boolean;epoch:number;profile:HeavyProfile;elapsed:number}>;
  let charging:Hold|undefined;
  let heavy:Readonly<{id:WeaponId;profile:HeavyProfile;power:number}>|undefined;
  type Rain=Readonly<{x:number;y:number;fromX:number;fromY:number;radius:number;damage:number;crit:boolean;
    practice:Readonly<{channel:'weapon'|'spell'|'defense';weight:number}>;color:string}>;
  let rain:Rain|undefined,rainTime=0;
  let buffered = false;
  let contact: Readonly<{ elapsed: number; critical: boolean; angle?: number; freeze: number }> | null = null;
  let shieldTime = 0, raised = false, spent = false;
  function lowerShield() { shieldTime = 0; raised = spent = false; }
  let spell: 'fire' | 'ice' | undefined;
  let jumpTime = 0, dashTime = 0, kickTime = 0;
  let jump: Readonly<Jump> | null = null;
  let dash: Readonly<Dash> | null = null;
  const contacts = new Set<Monster>();
  // One defender owns its receipts. A volley shares a token even across ticks.
  let resolved = new WeakSet<object>();
  let initiator: object | null = null, crowdTime = 0;
  function clear() {
    resolved = new WeakSet();
    initiator = null;
    crowdTime = 0;
    rain=undefined;rainTime=0;
    charging=heavy=undefined;
    spell = undefined;
    lowerShield();
    history.clear();
    locked = null;
    target = jump = dash = null;
    remaining = freeze = kickTime = 0;
    buffered = false;
    contact = null;
    contacts.clear();
  }
  let closed = false;
  return Object.freeze({
    dispose() { if (!closed) { closed = true; clear(); hits = 0; } },
    firstContact(attack: object) {
      if (closed || resolved.has(attack)) return false;
      resolved.add(attack);
      return true;
    },
    crowdProtected(source: object) { return initiator !== null && initiator !== source; },
    injuredBy(source: object, ward: number) {
      if (closed || initiator) return;
      initiator = source;
      crowdTime = 0.2 + Math.max(0, Math.min(3, ward || 0)) * 0.05;
    },
    advanceProtection(dt: number) {
      if (initiator && dt > 0 && (crowdTime -= dt) <= 1e-9) initiator = null;
    },
    get target() { return target && locked && enrollment(target) === locked ? target : null; },
    get remaining() { return remaining; },
    get buffered() { return buffered; },
    get freeze() { return freeze; },
    get hits() { return hits; },
    launchRain(mark:Rain,flight:number){
      if(closed||rain)return false;
      rain=Object.freeze({...mark});rainTime=flight;return true;
    },
    advanceRain(dt:number){
      if(!rain||(rainTime-=dt)>0)return;
      const mark=rain;rain=undefined;return mark;
    },
    recordSwing: history.start,
    weaponContact: history.contact,
    counterWindow: history.parried,
    get swingContactAt() { return contact?.elapsed ?? null; },
    get swingContact() { return contact; },
    get jump() { return jump; },
    spellPose(value?: 'fire'|'ice') { if (!closed) spell=value; },
    get spell() { return spell; },
    get kick() { return kickTime>0 ? 1-kickTime/KICK_SECONDS : undefined; },
    startKick() { if (!closed) kickTime=KICK_SECONDS; },
    advanceKick(dt:number) { if (!closed && dt>0) kickTime=Math.max(0,kickTime-dt); },
    get shield() { return shieldTime > 0 && !spent ? 'parry' : raised && !shieldTime ? 'guard' : null; },
    get defense(){
      if(dash?.dmg===0)return {kind:'dodge',progress:1-dash.t/DODGE_SECONDS} as const;
      if(shieldTime>0&&!spent || raised&&!shieldTime)return {kind:'guard',progress:1} as const;
      return undefined;
    },
    raiseShield() {
      if (closed) return;
      shieldTime = PARRY_SECONDS;
      raised = true;
      spent = false;
      buffered = false;
    },
    lowerShield,
    advanceShield(dt:number, held:boolean) {
      history.advance(dt);
      raised = raised && held;
      shieldTime = shieldTime - dt < 1e-9 ? 0 : shieldTime - dt;
    },
    parry() {
      if (closed || spent || shieldTime <= 0) return false;
      spent = true;
      return true;
    },
    get dash() { return dash; },
    lock(next: Monster | null, seconds = 0) {
      if (closed) return;
      locked = next ? enrollment(next) : null;
      target = next;
      remaining = next ? seconds : 0;
    },
    buffer(value: boolean) { if (!closed) buffered = value; },
    get charging(){return charging;},
    get heavy(){return heavy;},
    holdAttack(id:WeaponId,shield:boolean,epoch:number){
      if(closed||charging)return;
      charging=Object.freeze({id,shield,epoch,profile:heavyProfile(id,shield),elapsed:0});
    },
    advanceHold(dt:number){
      if(!charging||!(dt>0)||charging.elapsed>=charging.profile.seconds)return;
      charging=Object.freeze({...charging,elapsed:Math.min(charging.profile.seconds,charging.elapsed+dt)});
    },
    cancelHold(){charging=undefined;},
    beginSwing() {
      if(closed)return;
      const power=charging&&heavyPower(charging.profile,charging.elapsed);
      heavy=charging&&power?Object.freeze({id:charging.id,profile:charging.profile,power}):undefined;
      charging=undefined;
      contact=null;
    },
    hit(elapsed?: number, critical = false, angle?: number) {
      if (closed) return;
      hits++;
      if (!contact && elapsed !== undefined && Number.isFinite(elapsed) && elapsed >= 0)
        contact = Object.freeze({ elapsed, critical, angle, freeze });
    },
    resetHits() { hits = 0; },
    stop(seconds: number, stagger: number) {
      if (closed) return;
      freeze = Math.max(freeze, Math.min(0.05, (seconds + stagger) * 0.48));
    },
    resume(dt: number) { freeze = Math.max(0, freeze - dt); },
    leap(plan: Jump) {
      if (closed || jump) return;
      jumpTime = plan.t;
      const motion: Jump = Object.freeze({ ...plan, get t(): number { return jump === motion ? jumpTime : 0; } });
      jump = motion;
    },
    /** 空中按普攻一次，提交当前武器跳攻；重复按压不改写已承诺的落点。 */
    armJumpAttack(plan: Omit<Jump, 't' | 'total' | 'attack'>) {
      if (closed || !jump || jump.attack || jumpTime <= 0) return false;
      const current = jump;
      const motion: Jump = Object.freeze({
        ...plan,
        attack: true,
        total: current.total,
        travelTime: jumpTime,
        get t(): number { return jump === motion ? jumpTime : 0; },
      });
      jump = motion;
      return true;
    },
    advanceJump(dt: number) {
      if (!jump) return false;
      jumpTime -= dt;
      return jump.t <= 0;
    },
    land() { jump = null; },
    cancelJump() { jump = null; jumpTime = 0; },
    gust(plan: Dash) {
      contacts.clear();
      if (closed) return;
      dashTime = plan.t;
      const motion: Dash = Object.freeze({ ...plan, get t(): number { return dash === motion ? dashTime : 0; } });
      dash = motion;
    },
    advanceDash(dt: number) {
      if (!dash) return null;
      const step = stepGust(dash, dt);
      dashTime = step.remaining;
      return step;
    },
    contact(expected: Readonly<Dash>, monster: Monster) {
      if (!dash || dash !== expected || contacts.has(monster)) return false;
      contacts.add(monster);
      return true;
    },
    hasContact(monster: Monster) { return contacts.has(monster); },
    endDash(expected = dash) {
      if (expected !== dash) return;
      dash = null;
      contacts.clear();
    },
    clear,
    reset() { clear(); hits = 0; },
  });
}
