import { STUDIO, ENDINGS, studioProgress, endingAvailable } from '../../data';
import { createRelics } from './relics';
import { type MonsterKind,secrets,moonlit,sketches, ST, VALLEY_BRIDGE_MARK, KNIGHT_MARK, VALLEY_GUARD_MARK, type Interactable } from '../../data';

type Point = Readonly<{x:number;y:number}>;
type Frame = Point & {hp:number; at:number};

// The first bridge is the novice's only free stroke. Preserve it until the
// first outdoor kill, while the character is still in the initial quest loop.
export function protectsStarterBridge(stage: number, firstKill: boolean): boolean {
  return stage >= ST.WAKE && stage <= ST.CLEAR && firstKill === false;
}
export function createPages() {
  const marks = new Set<string>();
  const has = (id:string)=>marks.has(id);
  const relics=createRelics(has,id=>marks.add(id));
  const drawn = (id:string)=>has(id)||has('wet_'+id);
  const history:Frame[]=[];
  let clock=0;
  let hurtUntil=0;
  let cooldown=0;
  function clear() {
    relics.clear();
    history.length=0;
    hurtUntil=0;
  }
  function restore(values:readonly string[]=[],timers?:Readonly<{ring:number;undo:number}>) {
    clear();
    relics.reset(timers?.ring);
    marks.clear();
    for(const id of values) marks.add(id);
    clock=0;
    cooldown=timers?.undo??0;
  }
  function advance(dt:number,p:Point & {hp:number}) {
    clock+=dt;
    if(!history.length || clock-history[history.length-1].at>=0.05)
      history.push({x:p.x,y:p.y,hp:p.hp,at:clock});
    while(history.length>1 && history[1].at<=clock-3) history.shift();
  }
  function canUndo(){
    return has('learn_lamp') && clock<hurtUntil && clock>=cooldown && history.length>0;
  }
  function undo(pay:()=>boolean){
    if(!canUndo() || !pay()) return;
    const frame=history[0];
    clear();
    cooldown=clock+15;
    return frame;
  }
  function nearest(p:Point,anchors:number,day=1,h=12,protectBridge=false):Interactable|null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const s of secrets) {
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d > 23 || d >= bestD) continue;
      if (s.id === 'vendor' && h >= 4 && h < 22) continue;
      if (s.id === 'return' && !has('rescued')) continue;
      if (s.id === 'moon' && !moonlit(day,h)) continue;
      if (s.id === 'vine' && has('vine') || s.id === 'cave' && !has('vine')) continue;
      best = { ...s, kind:'object', r:23, id:'page_' + s.id };
      bestD = d;
    }
    for (const [i,s] of sketches.entries()) {
      if (i && !has('learn_' + sketches[i-1].id)) continue;
      const freeTrial = i === 0 && (!has('learn_bridge') || protectBridge);
      const reach = freeTrial && !drawn(s.id) ? 50 : 29;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d > reach || d >= bestD) continue;
      const label = has(s.id) ? '翻看画册' : drawn(s.id) ?
        (anchors ? '定稿 · 2 墨' : '草稿 · 占领墨锚后定稿') : s.label + (freeTrial ? ' · 试笔' : ' · 1 墨');
      best = { ...s, kind:'object', r:reach, id:'page_' + s.id, label };
      bestD = d;
    }
    return best;
  }
  function paint(id:string,anchors:number,pay:(ink:number)=>boolean,protectBridge=false){
    if(id==='return')return '谢谢你带我回来。第一夜起，每三夜月圆，月影湖南岸正中有路。';
    if(id==='vine'){
      if(has(id))return '已开';
      if(!has('learn_stone'))return '先回镇里学会擦除巨石。';
      if(!pay(1))return '还差一墨';
      marks.add(id);
      return '藤幕后露出一间岩洞，石壁刻着「精英守着能逆转生死的戒指」。';
    }
    if(id==='vendor'||id==='moon'||id==='cave'){
      const key=id==='vendor'?'cloak':id==='moon'?'staff':'brush';
      if(has(id)||has(key))return '这一页已经收进画册了。';
      if(id==='vendor'&&!pay(4))return '夜商：四滴墨，换一件萤火斗篷。';
      marks.add(id);
      return '自动佩戴 · '+relics.award(key);
    }
    const i=sketches.findIndex(s=>s.id===id);
    if(i<0 || (i && !has('learn_'+sketches[i-1].id)))return '这一笔还没学会';
    if(has(id))return '画册 · '+sketches.filter(s=>has(s.id)).map(s=>s.label).join('、');
    if(drawn(id)){
      if(!anchors)return id==='bridge' && protectBridge
        ? '首战前，练习的断桥不会褪色。以后的草稿会在午夜消失，占领墨锚再用两墨定稿。'
        : '午夜草稿会褪色。占领墨锚后再来，用两滴墨定稿。';
      if(!pay(2))return '定稿还需两滴墨';
      marks.delete('wet_'+id);
      marks.add(id);
      return '墨锚已锁住这一页，往后每一夜都会留下。';
    }
    if((i || has('learn_bridge')) && !(id==='bridge' && protectBridge) && !pay(1))return '缺墨了，镇外击败魔物再来。';
    marks.add('wet_'+id);
    marks.add('learn_'+id);
    return [protectBridge
      ? '桥通了！首战前它不会褪色。击败镇外魔物获得墨后，可以擦去西边三格的巨石。'
      : '桥通了！西边三格的巨石也能擦去。','石后往北三格，有棵枯树。','新芽冒出来了！向东临摹路灯。','灯火落纸。受伤后三秒内交互可耗一墨撤销，冷却十五秒。'][i];
  }
  const creatures:Record<MonsterKind,string>={
    thread_soldier:'残线小卒 · 绕过盾推，从背面反击',chroma_leech:'猎色水蛭 · 横移避开吸血',
    broken_mask:'破面幽灵 · 远离面具，从三枚碎片之间穿过',
    ink_moth:'墨蛾 · 翅膀两侧有墨粉，留在正前方',brush_imp:'画笔小鬼 · 贴近避开横扫',
    hourglass:'沙漏怪 · 留在空心环中央或退出外圈',
    paper_crane:'纸鹤 · 向收翼侧闪避',ruin_acolyte:'遗迹石侍 · 从双石片中间穿过',
    cave_scorpion:'洞穴蝎 · 贴身避开尾刺',joint_puppet:'木偶 · 转到正面避开回扫',
    lantern_wisp:'提灯幽灵 · 横移躲开慢速光弹',
    thorn_vine:'荆棘藤兽 · 离开脚下根刺',reed_serpent:'芦苇水蛇 · 横移避开直咬',
    shell_beetle:'甲壳虫 · 合甲时绕背，下砸后反击',
    cave_bat:'洞穴蝙蝠 · 离开俯冲落点',bristle_boar:'棘背野猪 · 侧闪引它撞墙',
    spore_mushroom:'菌帽行者 · 退到孢子圈外',marsh_crab:'沼泽蟹 · 举螯时绕背',
    forest_wolf:'灰狼 · 精英重击，狼王连扑两次',
    slime:'史莱姆 · 跃起后侧闪',goblin:'哥布林 · 绕过正面挥砍',
    eraser:'擦除团 · 注意近身攻击',goblin_king:'墨王 · 躲开蓄力范围',
  };
  function observe(kind:MonsterKind){
    if(has('seen_'+kind))return;
    marks.add('seen_'+kind);
    return creatures[kind];
  }
  function greet(id:string){
    if(has('today_'+id))return;
    marks.add('today_'+id);
    const rank=[1,2,3].find(i=>!has('bond_'+id+'_'+i));
    if(!rank)return;
    marks.add('bond_'+id+'_'+rank);
    return rank;
  }
  function home(){
    const entries=Object.entries(creatures).filter(([id])=>has('seen_'+id)).map(([,text])=>text);
    const friends=[...marks].filter(id=>id.startsWith('bond_')&&id.endsWith('_1')).length;
    const first=!has('pet');
    marks.add('pet');
    const ready=friends>=3&&entries.length>=2&&has('learn_lamp');
    const lines=[first?'你把我画在窗台，说明天就回来画尾巴。我叫小满，在这张纸上等了你十五年。':
      '我把爪印留在每个你走过的地方。今天的故事，能讲给我听吗？'];
    if(ready){
      lines.push(has('tail')?'你看，我的尾巴又长出一颗星星。':'你画上最后一截尾巴。小满跃下窗台，第一次在纸上投下了影子。');
      marks.add('tail');
    }else lines.push('教我认两种魔物，结识三位镇民，再把广场的灯临摹下来，好吗？');
    lines.push('画册 · '+friends+' 位朋友，'+entries.length+' 种生物。小满跟随，生命与魔力已恢复。');
    if(entries.length)lines.push(entries.join('　'));
    const items=relics.list();
    if(items.length)lines.push(items.join('　')+(relics.setBonus()?`　残墨套装 · 普攻 +${relics.setBonus()}`:''));
    return lines;
  }
  function midnight(protectBridge=false){
    for(const id of marks) if(id.startsWith('today_'))marks.delete(id);
    let faded=false;
    for(const id of marks) if(id.startsWith('wet_') && !(id==='wet_bridge' && protectBridge)) { marks.delete(id); faded=true; }
    clear();
    return faded;
  }
  function blocked(x:number,y:number,r:number){
    const dx=Math.abs(x-4200);
    if(dx<42+r && y>2608-r && y<2696+r &&
      (!has('vine')||dx>34-r||y<2618+r||(y>2684-r&&dx>16-r)))return true;
    for (let i = 0; i < 2; i++) {
      const s = sketches[i];
      if (Math.abs(x-s.x) < 16+r && Math.abs(y-s.y) < 7+r &&
          (!i || has('learn_bridge')) && !drawn(s.id)) return true;
    }
    return false;
  }
  function rewind(){
    const frame=history[0];
    if(!frame||clock-frame.at<2.95||!relics.rescue())return;
    clear();
    return frame;
  }
  function restoreValleyBridge(){
    if(has(VALLEY_BRIDGE_MARK))return false;
    marks.add(VALLEY_BRIDGE_MARK);
    return true;
  }
  function defeatValleyGuard(){
    if(has(VALLEY_GUARD_MARK))return false;
    marks.add(VALLEY_GUARD_MARK);
    return true;
  }
  const timers=()=>({ring:relics.ringTime(),undo:Math.max(0,cooldown-clock)});
  function recordStudio(id:string){
    if(has(id))return false;
    const trial=[STUDIO.gallery,STUDIO.deep,STUDIO.finale].find(t=>t.mark===id);
    if(trial? !has(trial.requires): !ENDINGS.some(e=>e.id===id)||studioProgress(has).ending||!endingAvailable(id,has))return false;
    marks.add(id);
    return true;
  }
  function defeatKnight(){
    if(has(KNIGHT_MARK))return false;
    marks.add(KNIGHT_MARK);
    return true;
  }
  return Object.freeze({timers,recordStudio,defeatKnight,restoreValleyBridge,defeatValleyGuard,home,greet,observe,rescueTraveler(){marks.add("rescued");},relics,rewind,restore,save:()=>[...marks],has,drawn,nearest,paint,midnight,blocked,
    clear,advance,canUndo,undo,hurt(){hurtUntil=clock+3;}});
}
