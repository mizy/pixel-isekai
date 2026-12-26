type Experience = Readonly<{ level: number; exp: number; expNext: number; maxHp: number; maxMp: number }>;
export function gainExperience(player: Experience, amount: number) {
  let { level, exp, expNext, maxHp, maxMp } = player;
  if (![amount, exp, level, expNext].every(Number.isSafeInteger) || amount < 0 || expNext <= 0 || level < 1)
    throw new RangeError('Invalid experience');
  exp += amount;
  while (exp >= expNext) {
    exp -= expNext;
    level++;
    expNext = 30 + level * 18;
    maxHp += 15;
    maxMp += 5;
  }
  return { level, exp, expNext, maxHp, maxMp };
}
