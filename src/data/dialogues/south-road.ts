import type { NpcSpawn } from '../characters/actors';
import { freezeData } from '../schemas/catalog';

// Two residents in existing, navigable forecourts. Their current shared cast
// is a temporary presentation until the art-factory owner supplies identities.
export const SOUTH_ROAD_RESIDENTS = freezeData([
  { id: 'south_keeper', name: '守驿人·诺伊', sprite: 'merchant', portrait: 9,
    tx: 166, tz: 224, wander: false, range: 0, speed: 0 },
  { id: 'river_netmender', name: '补网人·芮娜', sprite: 'villager', portrait: 21,
    tx: 171, tz: 295, wander: false, range: 0, speed: 0 },
] as const satisfies readonly NpcSpawn[]);

export type SouthRoadFacts = Readonly<{ chest: boolean; fishing: boolean; camp: boolean; side: string; encounter?: boolean; meadowEncounter?: boolean }>;

const keeper = (f: SouthRoadFacts): readonly string[] => {
  const first = '我是诺伊，负责这间南方驿站。河边补网的芮娜是我姐姐；她总把最后一份干粮留给过路人。';
  const route = f.chest && f.fishing
    ? '旧木箱里有补给，河湾也还有鱼。原来不用等镇上的商队，两条归路都能照顾赶路的人。芮娜听见准会高兴。'
    : f.chest
      ? '你找到了南野的旧木箱。那些墨和钱本来就是留给遇上坏天气的旅人的，拿着吧。若走得动，再去河湾看看芮娜的旧鱼竿。'
      : f.fishing
        ? '鱼竿还在！芮娜从前说，只要河里还有鱼，赶路的人就不至于饿着。南野的旧木箱也许还保留着商队的补给。'
        : '若你愿意帮忙，有两条路：沿南面官道到河畔营地，向西北寻旧木箱，或循湿石向西南去河湾试钓。走哪条都行。';
  const ending = f.side === 'lit' ? '格伦造的引路灯真管用，夜归的人能看见岸了。只是大家提起旧摆渡人时，忽然都叫不上她的名字。'
    : f.side === 'engraved' ? '刻名碑留下了小芦的名字。夜路依旧黑，我每天把驿站的灯点久一会儿。' : null;
  const hunt = f.meadowEncounter ? '从驿站沿官道向南约二十格，向西再走一段空旷草坡，会看见风草狼、菌帽行者和一株荆棘藤。狼追得快，孢子不宜近身久留，藤蔓起手先横移。备好药再去，不必挑战；回官道向北就是驿站。' : null;
  return [first, route, ...(hunt ? [hunt] : []), ...(ending ? [ending] : [])];
};

const netmender = (f: SouthRoadFacts): readonly string[] => {
  const first = '我叫芮娜。过去我在月影湖替小船补网，如今在这儿照看河湾，给南行的旅人留一条干净的线。';
  const route = f.fishing && f.chest
    ? '你既找到了旧箱，也用旧鱼竿钓到了东西。明天有人从北边过来，就请你告诉他：这条河还养得活人。'
    : f.fishing
      ? '鱼漂动起来了？那根旧线还能用，真好。鱼留给你，别急着赶路；河畔营地能休整。'
      : f.chest
        ? '诺伊的旧箱终于等到归人。你愿意的话，沿河湾东岸的湿石路回西边浅滩，去试试那根鱼竿。'
        : '往西到官道，走南面的湿石岔路，就能到河湾钓鱼点。北侧还有旧木箱，打开一个就算帮上了忙。';
  const camp = f.camp ? '火塘还温着，至少赶路的人有地方坐一会儿。' : '累了就去东边河畔营地；那里不用付钱。';
  const ending = f.side === 'lit' ? '夜里，湖边那盏灯让人知道哪里是岸。可我记不清一起补网的那位朋友叫什么了。'
    : f.side === 'engraved' ? '小芦。我终于能把她的名字说完整了。你看，网眼不全，结还可以补。' : null;
  const challenge = f.encounter ? '从河畔营地往东南，草岸有芦苇水蛇和沼泽蟹。再往东的荒岗是河岸残碑守卫，和西北遗迹的石像一样会重砸。学会闪避再挑战吧，不必打它；沿原路回营地就好。' : null;
  return [first, route, camp, ...(challenge ? [challenge] : []), ...(ending ? [ending] : [])];
};

/** The two routes and the older pond choice are actual saved facts; this
 * narrative adds no parallel quest, inventory mutation, or reward. */
export function southRoadDialogue(id: string, facts: SouthRoadFacts): readonly string[] | null {
  return id === 'south_keeper' ? keeper(facts) : id === 'river_netmender' ? netmender(facts) : null;
}
