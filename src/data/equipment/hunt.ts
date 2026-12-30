// Numeric values belong to the instance. Only the quality and the perk are derived.
export const HUNT_CAPACITY = 6;
export const HUNT_LIMITS = Object.freeze({
  attack: Object.freeze([1,3] as const),
  haste: Object.freeze([3,12] as const),
  critical: Object.freeze([2,8] as const),
  finisher: Object.freeze([10,30] as const),
});
type Affix = keyof typeof HUNT_LIMITS;
const keys = Object.freeze(Object.keys(HUNT_LIMITS) as Affix[]);
export type HuntRoll = Readonly<Record<Affix,number>>;
const tiers = Object.freeze(['普通','精良','稀有','史诗','传奇'] as const);
export function huntQuality(roll:HuntRoll) {
  return tiers[keys.filter(k=>roll[k]>0).length]!;
}
export function readHuntRoll(raw:unknown): HuntRoll|undefined {
  if (!raw || typeof raw!=='object') return;
  const r=raw as HuntRoll;
  for(const key of keys) {
    const n=r[key], [min,max]=HUNT_LIMITS[key];
    if(!Number.isInteger(n) || (n!==0 && (n<min||n>max)))return;
  }
  return Object.freeze({attack:r.attack,haste:r.haste,critical:r.critical,finisher:r.finisher});
}

// Conditional on receiving a weapon. Boss 0/20/45/30/5, elite 20/40/30/9/1.
export function rollHuntWeapon(source:'boss'|'elite', draw:()=>number, luck=0):HuntRoll {
  function pick(n:number) {
    const r=draw();
    if(!(r>=0&&r<1))throw new RangeError('Invalid hunt draw');
    return Math.floor(r*n);
  }
  // A worn piece can move up to three tickets from rare to epic. Keep the drop and legendary gates intact.
  const extra=Number.isInteger(luck)&&luck>0?Math.min(3,luck):0;
  const threshold=source==='boss'?[0,20,65-extra,95]:[20,60,90-extra,99];
  const ticket=pick(100);
  const count=threshold.filter(n=>ticket>=n).length;
  const remaining=[...keys];
  const result={attack:0,haste:0,critical:0,finisher:0};
  for(let i=0;i<count;i++) {
    const key=remaining.splice(pick(remaining.length),1)[0]!;
    const [low,high]=HUNT_LIMITS[key];
    result[key]=low+pick(high-low+1);
  }
  return Object.freeze(result);
}

// One mark improves a single existing affix. Nothing is rolled on preview or reload.
export type HuntTune='attack'|'haste'|'critical'|'finisher';
export const HUNT_TUNES=Object.freeze({attack:'攻击',haste:'攻速',critical:'暴击',finisher:'终段'});
export function tuneHunt(h:HuntRoll,key:HuntTune){
  const n=h[key],cap=HUNT_LIMITS[key][1];
  if(!n||n>=cap)return;
  return Object.freeze({...h,[key]:Math.min(cap,n+(key==='finisher'?5:key==='haste'?3:key==='critical'?2:1))});
}
