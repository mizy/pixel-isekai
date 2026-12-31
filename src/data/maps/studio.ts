import { weaponFamily } from '../equipment/weapons';
import { KNIGHT_MARK, VALLEY_BRIDGE_MARK, VALLEY_GUARD_MARK, type ValleyChoice } from './valley';

export const STUDIO = Object.freeze({
  foyer: Object.freeze({title:'首厅',requires:KNIGHT_MARK,back:'valley'}),
  gallery:Object.freeze({title:'展廊',requires:KNIGHT_MARK,back:'foyer',mark:'studio_puppet',
    boss:'faceless_puppet',x:224,y:120,start:144,hint:'击破举手的真身 · 东门通往深厅'}),
  deep:Object.freeze({title:'深厅',requires:'studio_puppet',back:'gallery',mark:'studio_color',
    boss:'chroma_devourer',x:240,y:126,start:190,hint:'退到环外或进入中心 · 东门通往终厅'}),
  finale:Object.freeze({title:'终厅',requires:'studio_color',back:'deep',mark:'studio_self',
    boss:'unfinished_self',x:240,y:126,start:190,hint:'看清临摹起手 · 胜利后走向北侧画布'}),
} as const);
export type StudioKey=keyof typeof STUDIO;

// Existing torn_folio decal beside the first room drawing table. Reading it
// is optional and does not replace either doorway or add a scene transition.
export const FOYER_FOLIO = Object.freeze({x:90,y:207,radius:23});
export type FoyerFolioFacts = Readonly<{choice?:ValleyChoice;puppet:boolean;color:boolean;cleared:boolean;ending?:string}>;
export function foyerFolioLines(f:FoyerFolioFacts):readonly string[]{
  const first='旧画桌旁的纸稿被翻到卷边，一页画船头的小灯，一页画岸边的名字。纸边的一点蓝色还没有褪尽。';
  const echo=f.choice==='lamp'?'你认得那团灯色。旁边写着：“只要还有人在赶路，就给他留下看得见的归途。”'
    : f.choice==='memory'?'你认得纸角的小小蓝旗。旁边写着：“就算船没有回来，那个人的名字也不该从册子里消失。”'
    : '纸上没有写完最后一句，像是在等待后来的人把它补上。';
  const progress=f.ending==='studio_home'?'你想起自己已经选择的归乡。合上画册，不等于忘记里面见过的人。'
    : f.ending==='studio_stay'?'你已经选择留在画中。把纸稿摊平，这一页还可以有新的清晨。'
    : f.ending==='studio_beyond'?'你已经选择画布之外。画稿边的那块空白，如今看起来不再像终点。'
    : f.cleared?'你已经走到画室深处。墨迹只剩下最后一笔，要怎么留下它，你仍可以自己决定。'
    : f.color?'你从深厅回来，才看清纸边的旧颜色：有些被遗忘的事，不是因为它们不值得画。'
    : f.puppet?'你在展廊见过没有面孔的画偶。纸上那些没画完的脸，忽然像是曾经存在过的人。'
    : '画稿下半页留着几张尚未完成的脸。你把折起的纸角放平；看不清的地方，留待亲眼去看。';
  return [first,echo,progress];
}
export function studioChallenge(key: Exclude<StudioKey,'foyer'>) {
  const trial = STUDIO[key];
  return { x: key === 'gallery' ? trial.start : trial.x, y: key === 'gallery' ? trial.y : trial.start,
    radius: 24, aggroR: 168 } as const;
}
export const STUDIO_ECHO = Object.freeze({
  x: 180, y: 120, stats: Object.freeze({ hp: 1, dmg: 0, name: '纸影', speed: 0, echo: true as const }),
});
/** Only the completed stroke can create a double. The encounter owns capacity and lifetime. */
export function finishedPuppetStroke(boss: string | undefined, before: number, after: number) {
  return boss === STUDIO.gallery.boss && before > 0 && after === 0;
}
export const ENDINGS=Object.freeze([
  Object.freeze({x:176,y:104,id:'studio_home',name:'归乡',text:'小满把童年的画册递给你。窗台上还留着那盏灯；晨星镇的屋檐下，从此多了一个人的影子。'}),
  Object.freeze({x:304,y:104,id:'studio_stay',name:'留在画中',text:'你把自己的名字写回纸上。小满把画册留在窗台；每个清晨，被擦去的人都会在这里醒来。'}),
  Object.freeze({x:240,y:104,id:'studio_beyond',name:'画布之外',text:'你把北桥的残线接在纸边，把第零笔留给画册之外。小满翻开下一页，被遗忘的人都能自己走出画框。'}),
]);
export function endingAvailable(id:string,has:(key:string)=>boolean){
  return has('studio_self') && (id!=='studio_beyond'||has(VALLEY_BRIDGE_MARK)&&has(VALLEY_GUARD_MARK));
}
export function studioProgress(has:(key:string)=>boolean){
  return {cleared:has('studio_self'),color:has('studio_color'),puppet:has('studio_puppet'),
    ending:ENDINGS.find(e=>has(e.id)),hidden:endingAvailable('studio_beyond',has)};
}

export function imitationStance(weapon:string){
  const family=weaponFamily(weapon);
  return family==='fist'?'拳':family==='bow'?'弓':family==='staff'?'棍':'剑';
}
