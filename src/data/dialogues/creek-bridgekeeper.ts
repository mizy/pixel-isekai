import type { NpcSpawn } from '../characters/actors';
import { freezeData } from '../schemas/catalog';

// Existing west-creek dry bank, off the original trail. Shared temporary cast;
// the independent character art remains with the animation factory owner.
export const CREEK_BRIDGEKEEPER = freezeData({
  id:'creek_bridgekeeper',name:'修桥人·榆川',sprite:'villager',portrait:19,
  tx:106,tz:82,wander:false,range:0,speed:0,
} as const satisfies NpcSpawn);
export type CreekBridgeFacts = Readonly<{ stone:boolean; chest:boolean }>;
/** Existing opened receipts are narrative facts; no second quest or reward. */
export function creekBridgeDialogue(f:CreekBridgeFacts):readonly string[]{
  const first='我是榆川。以前我在这条溪两岸修桥，给搬货和赶夜路的人留一块不滑的木板。';
  const route=f.stone&&f.chest
    ? '断碑没写完，木箱也空了。你把两头都走到了。那句话我想起来了些：「过桥者，归来时也替后来的人扶一下桥栏。」原来溪不是边界，是有人一次次把两岸接起来。'
    :f.stone
      ? '你见过东岸的半块断碑。后半句不是通行的咒语。北面的藤蔓旧木箱是我们修桥时留的补给，若还在，里面的东西就拿去用。'
      :f.chest
        ? '北边藤蔓木箱还在吗？里面原是修桥人留给赶路客的墨和零钱。旧桥另一头有半块断碑，有空去那边读读，我们曾在上面写过话。'
        : '北面旧路旁有只藤蔓木箱，过溪的东岸还有半块断碑。两边都可以先走，找不到也不必勉强。';
  return [first,route,'溪畔火塘可以休整，东侧旧鱼线也还能用。往遗迹不要追着魔物离开原路，天黑了就回桥头。'];
}
