import { freezeData } from '../schemas/catalog';
// 沿路发现点（v1.4）：不改变主线，只把 384×384 的镇外距离填上可探索的内容。
// 坐标单位：格（1 格 = 8m）；与 world.ts 的交互物件、game.ts 的对话奖励、save.ts 的发现记录共用。
export type PoiKind = 'chest' | 'camp' | 'fishing' | 'stele' | 'traveler';

export interface PoiReward {
  readonly ink?: number;
  readonly coin?: number;
  readonly herb?: number;
}

export interface PoiDef {
  readonly id: string;
  readonly kind: PoiKind;
  readonly name: string;
  /** 所在区域（仅用于提示文案） */
  readonly area: string;
  readonly tx: number;
  readonly tz: number;
  /** 交互时的一句动词（"调查" / "打开" / "垂钓" 等） */
  readonly verb: string;
  /** 交互对话（2–3 行） */
  readonly text: readonly string[];
  /** 已领取的一次性奖励 */
  readonly oneTimeReward?: PoiReward;
  /** 可重复领取的奖励（配合 cooldownHours） */
  readonly repeatReward?: PoiReward;
  /** 可重复交互的冷却（游戏小时） */
  readonly cooldownHours?: number;
  /** 是否回满生命与魔力（野营地） */
  readonly heal?: boolean;
  /** 一次性内容用完后 / 冷却中显示的短句 */
  readonly doneText: string;
  /** 冷却中显示的短句 */
  readonly waitText?: string;
}

export const POIS: readonly PoiDef[] = freezeData([
  // ---------- 镇北山道 → 月影湖 ----------
  {
    id: 'camp_north',
    kind: 'camp',
    name: '山道野营地',
    area: '镇北山道',
    tx: 171,
    tz: 99,
    verb: '休整',
    text: [
      '山道旁有一处背风的营地：石头围成的火塘还温着，帐篷上落着几片没画完的叶子。',
      '你在火塘边歇了歇脚。谁在这儿生过火？大概是赶路去月影湖的旅人。',
      '离营地先向北几步，再沿西侧官道南行；绕过石纹岔口，就能找到断碑。',
    ],
    heal: true,
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '火塘已经凉了，你坐下来喘了口气。',
    waitText: '刚歇过脚，火塘还没重新烧起来。',
  },
  {
    id: 'stele_north',
    kind: 'stele',
    name: '断碑·北山道',
    area: '镇北山道',
    tx: 166,
    tz: 122,
    verb: '查看',
    text: [
      '半截石碑歪在草里，碑面被风雨磨平，只剩几个方块字还能认：「……向北，水声起。」',
      '你伸手摸了摸碑面，指尖沾到一点没干透的墨。',
      '循磨亮的石纹沿官道北行，经过营地北面的岔路再向东北找旅人。夜间山道有魔物，带武器和药水再走。',
    ],
    oneTimeReward: { ink: 2 },
    doneText: '碑上的字迹安安静静的，墨已经干了。',
  },
  {
    id: 'traveler_north',
    kind: 'traveler',
    name: '迷路旅人',
    area: '镇北山道',
    tx: 182,
    tz: 86,
    verb: '交谈',
    text: [
      '一个背着行囊的旅人蹲在路边，正对着岔路发愁。',
      '「往北是月影湖，往西过溪是遗迹——我绕了三圈又回来了。这些干粮钱给你，路上也好有个照应。这地图真该画清楚些。」',
      '「回断碑，先沿来路向东绕回官道，再向南。营地在官道东边。」',
    ],
    oneTimeReward: { coin: 4 },
    doneText: '「顺着这条路走就到湖了，这回我记牢了。」',
  },
  {
    id: 'fishing_lake',
    kind: 'fishing',
    name: '月影湖钓鱼点',
    area: '月影湖',
    tx: 202,
    tz: 66,
    verb: '垂钓',
    text: ['南岸的浅滩上搁着一截旧木栈桥，湖面浮着两轮月亮。', '你甩下鱼线，等鱼漂有动静再收竿。'],
    repeatReward: { herb: 1 },
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '湖面很平静，今天先钓到这儿。',
    waitText: '鱼还没聚回来，过一会儿再来吧。',
  },

  // ---------- 镇西 → 溪流 → 西北遗迹 ----------
  {
    id: 'stele_west',
    kind: 'stele',
    name: '断碑·溪畔',
    area: '西北溪畔',
    tx: 132,
    tz: 74,
    verb: '查看',
    text: [
      '溪水边的断碑只剩半边，字迹被水汽泡得发胀：「……此溪为界，过桥者——」后半句断了。',
      '你擦掉碑上的青苔，露出一小段发光的符文。',
      '沿碑北边的旧路向西，顺着湿石折回南岸；有半截旧鱼线的地方才可下竿。',
    ],
    oneTimeReward: { ink: 2 },
    doneText: '断碑立在溪边，符文已经暗下去了。',
  },
  {
    id: 'fishing_creek',
    kind: 'fishing',
    name: '溪边钓鱼点',
    area: '西北溪畔',
    tx: 114,
    tz: 82,
    verb: '垂钓',
    text: ['溪水清得能看见底下的鹅卵石，一根木桩上还拴着半截鱼线。', '你借了那根鱼线，等鱼漂有动静再收竿。'],
    repeatReward: { herb: 1 },
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '溪水哗哗地流，鱼线轻轻晃了一下。',
    waitText: '溪里的鱼被你惊跑了，等一会儿再来。',
  },
  {
    id: 'chest_west',
    kind: 'chest',
    name: '藤蔓宝箱·溪畔',
    area: '西北溪畔',
    tx: 104,
    tz: 64,
    verb: '打开',
    text: ['一只旧木箱半埋在溪边草丛里，箱盖缠满了青藤。', '你拨开藤蔓，箱扣「咔」地弹开了。'],
    oneTimeReward: { ink: 3, coin: 6 },
    doneText: '木箱空了，只剩几根断掉的藤蔓。',
  },
  {
    id: 'camp_west',
    kind: 'camp',
    name: '溪畔旧营地',
    area: '西北溪畔',
    tx: 96,
    tz: 80,
    verb: '休整',
    text: ['溪边有一处旧营地，木架塌了一半，火塘里积着雨水。', '你在背风处坐下来，把鞋里的水倒干净。', '循北面车辙绕上旧路，顺着破木板的支路到藤蔓宝箱。'],
    heal: true,
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '旧营地的木架在风里轻轻响。',
    waitText: '刚在这里歇过，先把火塘晾一晾。',
  },

  // ---------- 东部森林 → 地牢林道 ----------
  {
    id: 'traveler_forest',
    kind: 'traveler',
    name: '迷路旅人',
    area: '东部森林',
    tx: 258,
    tz: 168,
    verb: '交谈',
    text: [
      '一个戴着破草帽的旅人在林缘打转，手里攥着画歪的地图。',
      '「林子东边有个石拱门，我进去看了一眼就出来了……不对，是没敢进去。顺着官道往西走就能回镇子，别学我乱拐。」',
      '「向东找石拱门？先绕过大藤蔓南角，到它东边再北上官道。林中魔物多，记得带药水。」',
    ],
    oneTimeReward: { coin: 4 },
    doneText: '「回镇沿官道向西；往东找林道，记得绕藤蔓南角，再从东边北上官道。」',
  },
  {
    id: 'stele_forest',
    kind: 'stele',
    name: '断碑·林道',
    area: '东部森林',
    tx: 284,
    tz: 166,
    verb: '查看',
    text: [
      '林道边的断碑爬满青苔，碑上刻着：「东行入林，勿听门后低语。」',
      '碑脚压着一枚风干的墨滴，像是谁故意留下的记号。',
    ],
    oneTimeReward: { ink: 2 },
    doneText: '断碑上的字被苔藓盖住了一半。',
  },
  {
    id: 'chest_forest',
    kind: 'chest',
    name: '藤蔓宝箱·林间',
    area: '东部森林',
    tx: 292,
    tz: 186,
    verb: '打开',
    text: ['一棵老树根下卡着只木箱，箱盖上垂着几条发亮的藤蔓。', '你扯断藤蔓，锁扣早就锈开了。'],
    oneTimeReward: { ink: 3, coin: 6 },
    doneText: '树根下只剩一只空木箱。',
  },
  {
    id: 'camp_bandit',
    kind: 'camp',
    name: '山贼营地',
    area: '东部森林',
    tx: 300,
    tz: 176,
    verb: '搜刮',
    text: [
      '林间空地上搭着两顶破帐篷，火堆还没熄，地上散着几枚铜币。',
      '「头儿」应该就在附近转悠——拿了东西就快走。',
    ],
    heal: true,
    cooldownHours: 2,
    oneTimeReward: { coin: 5 },
    doneText: '火堆快熄了，帐篷里空无一人。',
    waitText: '山贼营地已经被翻过一遍了，过会儿再来看看。',
  },

  // ---------- 南野 / 月影河畔 ----------
  {
    id: 'fishing_river',
    kind: 'fishing',
    name: '月影河钓鱼点',
    area: '月影河畔',
    tx: 146,
    tz: 312,
    verb: '垂钓',
    text: [
      '木桥下游的河湾水势平缓，岸边插着一根不知道谁留下的钓竿。',
      '河面映着这一页的尽头。你握住钓竿，观察鱼漂。',
    ],
    repeatReward: { herb: 1 },
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '河水慢慢流着，鱼漂一动不动。',
    waitText: '鱼漂刚安静下来，再等等吧。',
  },
  {
    id: 'camp_south',
    kind: 'camp',
    name: '河畔野营地',
    area: '月影河畔',
    tx: 176,
    tz: 298,
    verb: '休整',
    text: ['河边的草坡上有一处被踩平的营地，远处能听见桥板吱呀作响。', '你在这里歇了歇脚，风吹过原野。', '向西的岔口，顺湿石南折是河湾钓鱼点，循车辙向北则是旧木箱。两条路都可原路返回营地。'],
    heal: true,
    cooldownHours: 2,
    oneTimeReward: { coin: 2 },
    doneText: '草坡被风吹得沙沙响。',
    waitText: '刚歇过脚，先在附近走走吧。',
  },
  {
    id: 'chest_south',
    kind: 'chest',
    name: '旧木箱·南野',
    area: '月影河畔',
    tx: 148,
    tz: 282,
    verb: '打开',
    text: ['南边原野的灌木丛里露出一个箱角，锁上全是泥。', '你擦干净锁眼，把箱子撬了开来。'],
    oneTimeReward: { ink: 2, coin: 4 },
    doneText: '灌木丛里只剩一只空木箱。',
  },
  {
    id: 'stele_lake_return',
    kind: 'stele',
    name: '归舟记号石',
    area: '月影湖渔村',
    tx: 228,
    tz: 77,
    verb: '查看',
    text: [
      '晒网路口的小石牌刻了两道弯月：北向是归舟，南向是归人。渔民离家时把墨印留在这里，回来时补上最后一笔。',
      '沿村道向西北走，就能找到湖边的旧栈桥与钓鱼点；沿南面的陆路离开村子，便可循来时的山道回镇。石缝里有一点尚未干透的墨。',
    ],
    oneTimeReward: { ink: 1 },
    doneText: '墨已干了。西北面的旧栈桥仍有钓鱼点，鱼散了就过一会儿再来；归舟石不会再生出墨。',
  },
]);

export const POI_BY_ID: Readonly<Record<string, PoiDef>> = Object.freeze(Object.fromEntries(POIS.map((p) => [p.id, p])));
export const POI_TOTAL = POIS.length;

// The former watchkeeper's two authored POIs share one narrow, visible trail.
// Waypoints use tile coordinates; endpoints stay bound to the actual POI definitions.
export const FOREST_TRAIL_POINTS = Object.freeze([
  Object.freeze({ tx: POI_BY_ID.stele_forest!.tx, tz: 162 }),
  Object.freeze({ tx: POI_BY_ID.stele_forest!.tx, tz: POI_BY_ID.stele_forest!.tz }),
  Object.freeze({ tx: POI_BY_ID.stele_forest!.tx, tz: 173 }),
  Object.freeze({ tx: 288, tz: 173 }),
  Object.freeze({ tx: 288, tz: 180 }),
  Object.freeze({ tx: POI_BY_ID.chest_forest!.tx, tz: 180 }),
  Object.freeze({ tx: POI_BY_ID.chest_forest!.tx, tz: POI_BY_ID.chest_forest!.tz }),
]);

/** The north traveler remembers only the player's actual opened road receipts.
 * This is optional conversation content, not a new traveler outcome or reward. */
export function northTravelerClue(id: string, campOpened: boolean, steleOpened: boolean): readonly string[] | null {
  if (id !== 'traveler_north') return null;
  const name = '「我叫岑羽，替运药人把山路画在纸上。我想让他们赶在天黑前抵达湖边。」';
  const reply = campOpened && steleOpened
    ? '「你既歇过火塘，又读过断碑了。火塘是歇脚的地方，碑上的水声才是湖的记号。我会把两样都标在纸上，不让赶路的人再绕圈。」'
    : campOpened ? '「你已经在火塘歇过了？石圈旁的烟痕就是我画图休息时留下的。想核对湖的方向，可以沿旧官道去南边的断碑看看。」'
    : steleOpened ? '「你已经读到那半句水声了？那不是遗迹的回音，是月影湖。顺着官道绕到北面，旧火塘是途中能歇脚的地方。」'
    : '「我只记得官道边有火塘，再往南是断碑。要不要自己去看看，由你决定；我先把这条路画在纸上。」';
  return [name, reply];
}

/** The order-independent story uses the existing opened receipts, never a new reward or quest flag. */
export function forestTrailClue(id: string, steleOpened: boolean, chestOpened: boolean): readonly string[] | null {
  if (id === 'stele_forest') return chestOpened ? [
    '你把箱底的油纸与碑脚的墨滴对上了。这里曾有一名守夜人，留下记号，怕归来的伙伴认不出林道。',
    '原来这不是藏宝图，而是一条留给后来人的归路。',
  ] : [
    '碑脚还有一行浅刻：「沿碑旁的旧土路南行，转弯入林。老树根下，备着给归人的补给。」',
  ];
  if (id === 'chest_forest') return steleOpened ? [
    '箱底油纸上印着与断碑脚下一样的墨滴。',
    '「若我没能回镇，至少把归路留给后来的人。」原来守夜人留下的是一份不求回报的补给。',
  ] : [
    '箱底夹着张油纸：「若我没能回镇，至少把归路留给后来的人。」',
    '纸背画着断碑和一滴墨，旁注「林道旧土路北端」。也许那里有这段故事的前半句。',
  ];
  return null;
}


export type ForestTravelerOutcome = 'helped' | 'rested' | 'directed';
export const FOREST_TRAVELER_ID = 'traveler_forest';
export function forestTravelerOutcome(value: unknown): ForestTravelerOutcome | undefined {
  return value === 'helped' || value === 'rested' || value === 'directed' ? value : undefined;
}
export function forestTravelerPresentation(outcome: ForestTravelerOutcome | undefined) {
  if (outcome === 'directed' || outcome === 'rested') return { name: '旅人路标', verb: '查看', kind: 'stele' as const };
  if (outcome === 'helped') return { name: '受助旅人', verb: '交谈', kind: 'traveler' as const };
  return { name: '迷路旅人', verb: '交谈', kind: 'traveler' as const };
}

/** Homecoming story consumes only the original forest-traveler receipt.
 * Legacy rescued saves without a choice keep a neutral version. */
export function travelerHomecomingLines(outcome: ForestTravelerOutcome | undefined, side: string) {
  const path = outcome === 'directed'
    ? ['你还记得我吗？当时你没有把药水留给我，却把路说得很清楚。我叫梵恩，这回真的沿官道走回来了。',
       '我把找到的旧地图抄了一份贴在林缘路标上。现在有后来的人循着它回镇，不必和我一样绕圈。']
    : outcome === 'rested'
      ? ['是你！上次在林边把药水分给我的那个人。我叫梵恩。你后来也回来歇了脚，那一次终于轮到我帮你了。',
         '我把剩下的干粮交给了下一位走夜路的旅人，又留了一块路标。我们不必把所有温暖都记成欠账。']
      : ['我是梵恩，过去总在东边林道迷路。现在我终于坐在镇上的路边，不再担心又被树影绕回原地。'];
  const pond = side === 'lit' ? '罗莎说湖边的引路灯已经造好。我想把从林边带回来的纸地图夹在那盏灯附近，让夜归的人认得路。'
    : side === 'engraved' ? '听说湖边刻着小芦的名字。我在自己画的路线旁也写下梵恩两个字：走到哪里，都别把回来的名字弄丢。' : null;
  return [...path, ...(pond ? [pond] : [])];
}

export function travelerTavernLine(outcome: ForestTravelerOutcome | undefined) {
  if(outcome === 'directed')return '酒馆西边那位归来的旅人叫梵恩，他说你替他指了路。他把旧地图留在林缘，今天我给他留了一碗热汤。';
  if(outcome === 'rested')return '梵恩回来后说，你分给他药水，他也终于有机会给你留干粮。能互相照应，比谁多欠一枚铜币重要。';
  if(outcome === 'helped')return '林边去了个照应过路人的旅人，等他肯回镇，我会给他留一碗热汤。';
  return null;
}

export interface PoiSave {
  found: boolean;
  /** 一次性内容是否已领取（可重复交互点：首次奖励是否已拿） */
  opened: boolean;
  /** 可重复交互点的下次可用时间（绝对游戏小时） */
  usedAbs: number;
  /** 林道旅人的可选后日谈结果，旧档未选择则省略。 */
  travelerOutcome?: ForestTravelerOutcome;
}
