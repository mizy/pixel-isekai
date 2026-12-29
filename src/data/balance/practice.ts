// Saved input, never saved derived attributes. Each tuple covers one XP settlement.
export type PracticeSample = readonly [weapon:number, spell:number, defense:number];
export type PracticeHistory = Readonly<{
  from: number;
  encounters: number;
  recent: readonly PracticeSample[];
}>;
export const PRACTICE_WINDOW = 6;
export const PRACTICE_LIMIT = 12;
export const PRACTICE_BUDGET = 6;

export function readPractice(raw:unknown, level:number):PracticeHistory|undefined {
  if (!raw || typeof raw!=='object' || !Number.isSafeInteger(level) || level<1) return;
  const {from,encounters,recent}=raw as PracticeHistory;
  if (!Number.isSafeInteger(from) || from<1 || from>level ||
      !Number.isSafeInteger(encounters) || encounters<0 || encounters>1e9 ||
      !Array.isArray(recent) || recent.length!==Math.min(encounters,PRACTICE_WINDOW)) return;
  const samples:PracticeSample[]=[];
  for(const row of recent) {
    if (!Array.isArray(row) || row.length!==3) return;
    const [weapon,spell,defense]=row;
    if (![weapon,spell,defense].every(v=>Number.isInteger(v) && v>=0 && v<=PRACTICE_LIMIT)
      || weapon+spell+defense===0) return;
    samples.push(Object.freeze([weapon,spell,defense]));
  }
  return Object.freeze({from,encounters,recent:Object.freeze(samples)});
}

// Each encounter has the same vote, independent of enemy HP, attack count and duration.
export function practiceGrowth(history:PracticeHistory, level:number) {
  const rows=history.recent;
  const budget=Math.min(PRACTICE_BUDGET,Math.max(0,level-history.from));
  // Six denominators <= 36. Even the largest scaled numerator is a safe integer.
  const sum=rows.length?[0,0,0]:[1,1,1];
  let product=1;
  for(const row of rows) {
    const total=row[0]+row[1]+row[2];
    for(let i=0;i<3;i++) sum[i]=sum[i]*total+row[i]*product;
    product*=total;
  }
  const total=sum[0]+sum[1]+sum[2];
  const share=Object.freeze(sum.map(s=>s/total));
  // Keep fractional shares in the history. Only round the final displayed stat.
  return Object.freeze({budget,share,weapon:Math.round(budget*sum[0]/total),
    spell:Math.round(budget*sum[1]/total),guard:Math.round(budget*sum[2]/(2*total))});
}
export type PracticeGrowth = ReturnType<typeof practiceGrowth>;
