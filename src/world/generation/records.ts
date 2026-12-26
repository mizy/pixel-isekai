// 区域工厂独占的扁平记录。只在无绘制的查询入口封存，旧入口沿用原对象。
export function readonlyRecords<T extends object>(items: T[]): readonly Readonly<T>[] {
  for (const item of items) Object.freeze(item);
  return Object.freeze(items);
}
