// 晨曦三视图原画的像素选区和绑定原点。每个选区用原帧内坐标，半开区间。
// 重叠边缘用作关节余量，遮挡下的底色在加载时补齐。运行时绝不改写纹理。
import { bindShield } from './shield';
import { bindCloth, CLOTH_ROWS } from './cloth';
import { WEAPONS, weaponFamily, type WeaponId } from '../../data';
import { residentParts } from './humanoid-residents';

export type HeroView = 'front' | 'back' | 'side';
export type HeroPart = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  u: number;
  v: number;
  tipLength?: number;
}>;
type Cut = readonly [number, number, number, number, number, number];
type Palette = Readonly<
  Record<'head' | 'scarf' | 'coat' | 'torso' | 'upper' | 'glove' | 'thigh' | 'boot', Cut>
>;
function pattern(
  head: Cut,
  scarf: Cut,
  coat: Cut,
  torso: Cut,
  upper: Cut,
  glove: Cut,
  thigh: Cut,
  boot: Cut,
): Palette {
  return Object.freeze({ head, scarf, coat, torso, upper, glove, thigh, boot });
}
function cut(...tuple: Cut) {
  return Object.freeze(tuple);
}

const front = pattern(
  cut(28, 23, 66, 53, 47, 52),
  cut(57, 55, 72, 65, 58, 57),
  cut(29, 69, 66, 87, 47, 70),
  cut(36, 50, 59, 73, 47, 69),
  cut(32, 56, 41, 69, 38, 58),
  cut(31, 65, 40, 75, 36, 66),
  cut(40, 71, 48, 85, 44, 73),
  cut(37, 81, 48, 94, 44, 82),
);
const back = pattern(
  cut(30, 23, 67, 50, 49, 49),
  cut(27, 55, 47, 66, 46, 56),
  cut(31, 68, 67, 87, 49, 69),
  cut(38, 48, 60, 73, 49, 69),
  cut(34, 57, 43, 68, 40, 59),
  cut(33, 65, 42, 75, 38, 66),
  cut(42, 71, 50, 85, 46, 73),
  cut(39, 81, 49, 94, 45, 82),
);
const side = pattern(
  cut(30, 26, 66, 55, 49, 53),
  cut(27, 56, 45, 68, 44, 57),
  cut(30, 68, 59, 87, 48, 70),
  cut(42, 52, 57, 74, 49, 69),
  cut(42, 56, 51, 71, 47, 59),
  cut(42, 67, 51, 78, 47, 68),
  cut(45, 73, 55, 87, 50, 74),
  cut(46, 84, 59, 94, 49, 85),
);

const blades = Object.freeze({
  apprentice_sword: Object.freeze(['#4d6282', '#c6e5ed', '#f5ffff', 24] as const),
  iron_sword: Object.freeze(['#594760', '#d89956', '#fff1bc', 28] as const),
  gale_dualblade: Object.freeze(['#196971', '#46c9ab', '#e2ffbf', 20] as const),
  traveler_spear: Object.freeze(['#41716a', '#a8ddc7', '#f0fbc5', 28] as const),
  boxing_gloves: ['#432339','#e15038','#ffcf73',6],
  oak_staff: ['#3d212c','#995630','#ffd570',26],
  hunting_bow: ['#542435','#d99746','#ffedaf',18],
} as const satisfies Partial<Record<WeaponId,readonly [string,string,string,number]>>);

// Optional authored grip pixels, relative to the same 15×46 cell as the default bow.
type BowArt = Readonly<{rows:readonly string[]; palette:Readonly<Record<string,string>>; tipLength:number}>;
const bowArt:Readonly<Partial<Record<WeaponId,BowArt>>> = Object.freeze({
  reed_shortbow: {
    rows: [
      '...............',
      '...............',
      '...............',
      '...............',
      '...............',
      '...............',
      '...............',
      '..oao..........',
      '.oLbdo.........',
      '..olBdo........',
      '..qolbdo.......',
      '..q...olbdo....',
      '..q....oLbdo...',
      '..q.....olbdo..',
      '..q.....olBdo..',
      '..q.....olBdo..',
      '..q.....olBdo..',
      '..q....olbdo...',
      '..q....olbdo...',
      '..q...olBdo....',
      '..q...oabdo....',
      '..q..oabdo.....',
      '..q..ohTto.....',
      '..q..ohTto.....',
      '..q..ohhto.....',
      '..q..ohTto.....',
      '..q..ohTto.....',
      '..q..oabdo.....',
      '..q...oabdo....',
      '..q...oLBdo....',
      '..q....olBdo...',
      '..q....olBdo...',
      '..q.....olBdo..',
      '..q.....oLBdo..',
      '..q....olBdo...',
      '..q....olBdo...',
      '..q...olBdo....',
      '..q..olBdo.....',
      '..olBdo........',
      '.olBdo.........',
      '..oao..........',
      '...............',
      '...............',
      '...............',
      '...............',
      '...............',
    ],
    palette: {"o": "#332535", "d": "#80533e", "b": "#b67b46", "B": "#c49253", "l": "#edbd76", "L": "#ffe0a2", "q": "#e1d6ac", "t": "#244c55", "T": "#3b8180", "h": "#80bfad", "a": "#ce9f5a"},
    tipLength: 17,
  },
});
for (const [id, art] of Object.entries(bowArt)) {
  if (weaponFamily(id)!=='bow' || art.rows.length!==46 || !(art.tipLength>0 && art.tipLength<=24) ||
      art.rows.some(row=>row.length!==15 || [...row].some(k=>k!=='.' && !Object.hasOwn(art.palette,k))) ||
      art.rows[24]![7]==='.') throw new Error('Invalid bow grip: '+id);
}

function grip(id:WeaponId) {
  if (Object.hasOwn(blades,id)) return blades[id as keyof typeof blades];
  switch (weaponFamily(id)) {
    case 'bow': return blades.hunting_bow;
    case 'staff': return blades.oak_staff;
    case 'fist': return blades.boxing_gloves;
    default: return blades.apprentice_sword;
  }
}

function weapon(c: CanvasRenderingContext2D, id: WeaponId) {
  const [edge, core, light, len] = grip(id);
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  if (id==='gale_dualblade') {
    // One tapered short sword per grip. Only the final two pixels form the point.
    box('#142237',-2,-len+2,5,len+3);
    box(edge,-2,-len+2,5,len-6);
    box(core,-1,-len,3,len-4);
    box(light,0,-len-2,1,len-2);
    box('#fffadd',1,-len+2,1,6);
    box('#2b2837',-5,-5,11,3);
    box('#e6b35e',-5,-5,11,1);
    box('#ffe38c',-2,-6,5,3);
    box(edge,-1,-6,3,2);
    box('#71482f',-1,-2,3,6);
    box('#eec679',-1,4,3,2);
    return;
  }
  if (weaponFamily(id)==='fist') {
    box(edge,-5,-8,11,12); box(core,-4,-7,9,8); box(light,-3,-6,6,2);
    box(light,-4,1,9,2); box(edge,0,-4,1,4);
    return;
  }
  if (weaponFamily(id)==='staff') {
    box(edge,-2,-28,5,41); box(core,-1,-27,3,39);
    box('#ce9451',0,-25,1,35);
    box('#59372c',-2,-4,5,10);
    for(const y of [-27,-24,8,11]) box(light,-2,y,5,1);
    return;
  }
  if (weaponFamily(id)==='bow') {
    const art=bowArt[id];
    if (art) {
      art.rows.forEach((line,y)=>[...line].forEach((key,x)=>{
        if (key!=='.' && key!=='q') box(art.palette[key]!,x-7,y-24,1,1);
      }));
      return;
    }

    for(let y=-18;y<=18;y++){
      const x=3-Math.floor(y*y/43);
      box(edge,x-1,y,4,1); box(core,x,y,2,1);
    }
    box(light,2,-3,4,6);
    return;
  }
  if (id === 'traveler_spear') {
    // Slender shaft and leaf-shaped steel point. The rig sets the full shaft length.
    box('#231c29',-1,-23,3,36);
    box('#bc8050',0,-23,1,35);
    box('#623b34',-1,-6,3,14);
    box('#c39758',0,-6,1,14);
    for(const y of [-20,-7,7,11])box('#ffd87c',-1,y,3,1);
    box(edge,-1,-len+1,3,7);
    box(edge,-3,-len+4,7,3);
    box(core,-2,-len+3,5,3);
    box(light,0,-len-2,1,9);
    box('#f7c660',-2,-len+7,5,1);
    box('#a13931',-3,-len+8,2,3);
    box('#ee7540',-4,-len+10,2,2);
    return;
  }
  box('#1c192e', -2, -len, 5, len + 5);
  box('#ba6d3b', 0, 0, 1, 5);
  box(edge, -2, -len, 5, len - 4);
  box(core, -1, -len - 1, 3, len - 4);
  box(light, 0, -len - 2, 1, len - 4);
  box('#412640', -6, -5, 13, 3);
  box('#f7ba58', -5, -5, 11, 2);
  box(light, -1, -6, 3, 3);
  box(edge, 0, -5, 1, 1);
}

function buildView(c: CanvasRenderingContext2D, source: CanvasImageSource, row: number, bind: Palette) {
  let slot = 3; // baked original body slots stay exactly where they were
  function part(key: keyof Palette, reflect = false): HeroPart {
    const [x, y, r, b, u, v] = bind[key];
    const w = r - x,
      h = b - y,
      offset = slot++ * 48;
    const sideView = bind === side;
    const flip = reflect && !sideView;
    const axis = bind.torso[4];
    const left = flip ? 2 * axis - r : x;
    c.save();
    c.translate(offset, 0);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    if (sideView && reflect) c.filter = 'brightness(70%)';
    // 原图仅一侧下肢完全可见。远侧复用同一靴形，关节独立驱动。
    if (key === 'thigh' || key === 'upper' || key === 'torso') {
      c.fillStyle = key === 'upper' ? '#17384a' : '#251f35';
      c.fillRect(2, 2, w - 4, h - 3);
    }
    c.drawImage(source, left, 96 * row + y, w, h, 0, 0, w, h);
    if (key === 'torso') {
      // 去掉已独立绑定的袖口、围巾和被遮挡的手套。
      c.clearRect(0, 7, 3, h - 7);
      c.clearRect(w - 3, 7, 3, h - 7);
      if (sideView) {
        c.fillStyle = '#1d3748';
        c.fillRect(0, 7, 8, h - 10);
      }
    }
    if (key === 'coat') {
      // 裙摆外片各自遮住腿根，脚靴不随衣摆二次绘制。
      c.clearRect(axis - left - 6, 9, 13, h - 9);
      c.clearRect(0, 0, 10, 5);
      c.clearRect(w - 9, 0, 9, 5);
    }
    if (key === 'scarf') {
      c.clearRect(bind === front ? 0 : w - 3, 0, 3, h);
    }
    c.restore();
    return Object.freeze({
      x: offset,
      y: row * 48,
      width: w,
      height: h,
      pivotX: flip ? r - u : u - x,
      pivotY: v - y,
      u: flip ? 2 * axis - u : u,
      v,
    });
  }
  function limb(opposite: boolean) {
    return Object.freeze({
      upper: part('upper', opposite),
      glove: part('glove', opposite),
      thigh: part('thigh', opposite),
      boot: part('boot', opposite),
    });
  }
  return Object.freeze({
    head: part('head'),
    torso: part('torso'),
    scarf: part('scarf'),
    coat: part('coat'),
    near: limb(bind !== side),
    far: limb(bind === side),
  });
}

// Use the unused right half of the first weapon cell, keeping every existing UV stable.
function starStaff(c: CanvasRenderingContext2D, row: number): HeroPart {
  const crown = [
    '.....w.....','....gwg....','...gaawg...','.g.gacag.g.','g.gacwcag.g',
    'gg.gacag.gg','.gggaaggg..','..gggwgg...','...ggggg...','....gag....',
  ];
  c.fillStyle='#271d46';c.fillRect(22,11,5,34);
  c.fillStyle='#775396';c.fillRect(23,11,3,33);
  c.fillStyle='#ffcd72';c.fillRect(23,13,2,28);
  const colors:Record<string,string>={w:'#fffde0',g:'#ffc66a',a:'#4b56cd',c:'#70f4ff'};
  crown.forEach((line,y)=>[...line].forEach((id,x)=>{
    if(id!=='.'){c.fillStyle=colors[id];c.fillRect(19+x,2+y,1,1);}
  }));
  return Object.freeze({x:17,y:row*48,width:15,height:46,pivotX:7.5,pivotY:32,u:0,v:0,tipLength:30});
}

function buildWeapons(c: CanvasRenderingContext2D, row: number) {
  return Object.freeze(
    Object.fromEntries(
      WEAPONS.map(({id,family}, slot) => {
        const pivotY=family==='bow'?24:32;
        // First three original weapon cells; new cells start after all 15 old atlas slots.
        const x = (slot < 3 ? slot : 15 + slot - 3) * 48;
        c.save();
        c.translate(x + 7,pivotY);
        weapon(c, id);
        // Solid texel outside the bow crop for animated string and shaft layers.
        if(family==='bow'){c.fillStyle='#ffebba';c.fillRect(10,0,1,1);}
        c.restore();
        return [
          id,
          Object.freeze({
            x, y: row * 48, width: 15, height: slot>=3 ? 46 : 39, pivotX: 7, pivotY, u: 0, v: 0,
            tipLength: bowArt[id]?.tipLength ?? grip(id)[3] + 2,
          }),
        ];
      }),
    ) as Record<WeaponId, HeroPart>,
  );
}

export type HeroSkin = NonNullable<ReturnType<typeof bindHero>>;
export type HumanoidSkin = HeroSkin;
export type HumanoidPart = HeroPart;

export function bindHero(source: HTMLImageElement | HTMLCanvasElement) {
  if (source.width !== 384 || source.height !== 384) return;
  return bindSheet((c, row, view) => buildView(c, source, row, { front, back, side }[view]));
}

export function bindResidentSkin(source: HTMLImageElement, cell: number): HeroSkin | undefined {
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  if (width !== 720 || height !== 144) return;
  const parts = residentParts(cell);
  if (!parts) return;
  return bindSheet((_, _row, view) => parts[view], source);
}

function bindSheet(
  body: (c: CanvasRenderingContext2D, row: number, view: HeroView) => ReturnType<typeof buildView>,
  image?: HTMLImageElement,
) {
  const sheet = document.createElement('canvas');
  sheet.width = 48 * (15 + WEAPONS.length - 3);
  const height = 48 * 3 + 12;
  sheet.height = height + (image ? 0 : CLOTH_ROWS) + 48;
  const c = sheet.getContext('2d');
  if (!c || typeof c.clip !== 'function') return;
  c.imageSmoothingEnabled = false;
  if (image) c.drawImage(image, 0, 0);
  c.fillStyle = '#100b2699';
  c.beginPath();
  c.ellipse(21, 150, 21, 6, 0, 0, Math.PI * 2);
  c.fill();
  const shadow = Object.freeze({ x: 0, y: 144, width: 42, height: 12 });
  function view(row: number, name: HeroView) {
    c!.save();
    c!.translate(0, row * 48);
    const weapons = buildWeapons(c!, row);
    const binding = Object.freeze({ ...body(c!, row, name), weapons, starStaff:starStaff(c!,row) });
    c!.restore();
    return binding;
  }
  const front = view(0, 'front'), back = view(1, 'back'), side = view(2, 'side');
  const dress = image ? undefined : bindCloth<HeroPart>(c, [front, back, side], height);
  return Object.freeze({ sheet, shield:bindShield(c,sheet.height-48), shadow, front, back, side, ...(dress && { dress }) });
}
