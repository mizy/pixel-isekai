import type { NpcSpawn } from '../characters/actors';
import { freezeData } from '../schemas/catalog';

// Already-open forecourt of the existing lake village. Use the existing cast
// temporarily; character-specific art and motions remain with the factory.
export const LAKE_WATCHER = freezeData({ id:'lake_watcher', name:'晒网人·缇雅',
  sprite:'villager', portrait:17, tx:222, tz:78, wander:false, range:0, speed:0 } as const satisfies NpcSpawn);

export type LakeWatchFacts = Readonly<{ fishing:boolean; stone:boolean; moon:boolean; staff:boolean; moonOpen:boolean }>;

/** Existing fishing, return stone, timed crossing and relic remain the owners
 * of progress and rewards. This resident only reads those existing facts. */
export function lakeWatchDialogue(f: LakeWatchFacts): readonly string[] {
  const first='我是缇雅。村里的人常把晾好的鱼分成两份，自己留一份，另一份给还没回岸的船。';
  const memory=f.fishing&&f.stone?'你见过旧栈桥，也读过归舟石了。那些墨印不是催人赶路的，是为了让回岸的人有地方歇脚。'
    : f.fishing?'你在西北旧栈桥试过那根鱼竿。村东的归舟石还记着船回来时该补的那道墨。'
    : f.stone?'你读到了归舟石。想换个心情，可以去西北边旧栈桥钓鱼，留下的东西归你。'
    : '村东的归舟石留着船的记号，西北旧栈桥还可以钓鱼。如果不想赶路，就在那里坐一会儿。';
  const timing=f.moon?'你从湖心带回过那点星光。它已经在你的画册里了，不用再冒险去拿第二次。'
     : f.staff?'你的画册已收有星辉法杖，湖心这份星光不会再发第二次。不过月圆水路仍可走，只去看水面也行。'
     : f.moonOpen?'看，湖正南岸中间那条月光路出现了！沿水心直向北，天亮前回到岸上；这条路不需要墨。'
     : '那条月光路不是普通的木桥。第一夜起，每三夜月圆，二十点后直到次日五点才出现。现在水上没路，别踩进去。';
  const route='村外草地和湖岸都有魔物巡游。去旧栈桥前备好药，受追击就先回村口；不必把所有发现一次做完。';
  return [first,memory,...(f.fishing?[]:['旧栈桥边还搁着一根老鱼竿。先等鱼漂有动静再收，早了晚了就再试一次。累了也可以先离开，别为一条鱼硬撑。']),route,timing];
}
