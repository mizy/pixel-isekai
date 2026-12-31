import { STUDIO, ENDINGS, studioChallenge, studioProgress, endingAvailable, FOYER_FOLIO, foyerFolioLines } from '../../data';
import { KNIGHT_MARK, COLOR, TILE, VALLEY, VALLEY_BRIDGE_MARK, VALLEY_GUARD_MARK, valleyClueLines, valleyFerryLines, valleyWatchNoteLines, valleyPigmentLedgerLines, type ValleyChoice } from '../../data';
import { valleyChoiceIntent } from '../../ui';
import { present } from './battleFeedback';
import { sessionPort } from './ports';

export const valleyStoryPort=sessionPort(
  ['chooseEnding','challengeStudio','crossStudio','challengeKnight','valley','areas','pages','prepareValley','repairValleyBridge','quest','quests','player','activeSlot','input','pressed','collectSave','persistSnapshot',
    'openDialogue','commitValleyChoice','restAtValleyLamp','motion','vitals','audio','addToast'],
  ['mode'],
);
export function createValleyStory(session:ReturnType<typeof valleyStoryPort>){
  const near=(loc:Readonly<{tx:number;tz:number}>,radius=28)=>
    Math.hypot(session.player.x-(loc.tx+.5)*TILE,session.player.y-(loc.tz+.5)*TILE)<radius;
  function target(){
    if(!session.valley)return null;
    if(session.valley.studio){
      const room=session.valley.studio.room,key=room.key;
      const to=room.portalAt(session.player)?.to;
      if(to)return to==='valley'||session.pages.has(STUDIO[to].requires)?to:null;
      const p=session.player;
      if(key==='foyer')return Math.hypot(p.x-FOYER_FOLIO.x,p.y-FOYER_FOLIO.y)<FOYER_FOLIO.radius?'foyerFolio':null;
      if(session.valley.monsters.some(m=>!m.dead))return null;
      if(key==='finale'&&session.pages.has('studio_self')&&ENDINGS.some(e=>Math.hypot(p.x-e.x,p.y-e.y)<22))return 'ending';
      const {x,y,radius}=studioChallenge(key);
      if(!session.valley.monsters.length&&Math.hypot(p.x-x,p.y-y)<radius)
        return session.pages.has(STUDIO[key].mark)?'rematch':'trial';
      return null;
    }
    if(session.pages.has(KNIGHT_MARK)&&session.quest.valleyChoice&&
      Math.hypot(session.player.x-VALLEY.studio.x,session.player.y-VALLEY.studio.y)<24)return 'foyer';
    if(session.quest.valleyChoice&&near(VALLEY.knightBanner,24)&&
      !session.valley.monsters.some(m=>m.fieldBoss==='broken_thread_knight'))return 'knight';
    if(near(VALLEY.destination,34))return 'ferry';
    if(near(VALLEY.bridgeWest,27)||near(VALLEY.bridgeEast,27))return 'bridge';
    if(session.quest.valleyChoice==='lamp'&&near(VALLEY.lamp,30))return 'lamp';
    if(session.quest.valleyChoice==='memory'&&near(VALLEY.memory,30))return 'memory';
    if(near(VALLEY.clue,26))return 'clue';
    if(near(VALLEY.watchNote,25))return 'watchNote';
    if(near(VALLEY.pigmentLedger,25))return 'pigmentLedger';
    return null;
  }
  // A skipped dialogue can only preview. A fresh interaction at that canvas commits.
  const previews=new WeakMap<object,string>();
  const preview=()=>session.valley?.studio&&previews.get(session.valley.studio.room);
  const endingHere=()=>ENDINGS.find(e=>Math.hypot(session.player.x-e.x,session.player.y-e.y)<22);
  function chooseEnding(id:string){
    if(session.mode!=='play'||target()!=='ending'||session.activeSlot===null||endingHere()?.id!==id||
      !endingAvailable(id,session.pages.has)||studioProgress(session.pages.has).ending)return false;
    try{
      const data=session.collectSave(session.activeSlot);
      if(!session.persistSnapshot({...data,pages:[...(data.pages??[]),id]}))throw Error();
    }catch{
      present(()=>session.addToast('保存失败 · 请重新确认结局',COLOR.red));return false;
    }
    if(!session.pages.recordStudio(id))return false;
    present(()=>session.addToast('结局已记录 · 从南门返回自由探索',COLOR.gold));
    return true;
  }
  function valleyStoryPrompt():string|null{
    const key=session.input.touchMode?'':'[E] ';
    switch(target()){
      case 'valley':return key+'返回河谷';
      case 'foyer':return key+'进入画室首厅';
      case 'gallery':return key+'进入展廊';
      case 'foyerFolio':return key+'阅读旧画桌旁的残稿';
      case 'deep':return key+'进入深厅';
      case 'finale':return key+'进入终厅';
      case 'trial':return key+'触碰画布 · 开战';
      case 'rematch':return key+'触碰画布 · 再战';
      case 'ending':return key+(studioProgress(session.pages.has).ending?'回看结局':(preview()===endingHere()?.id?'确认落笔 · ':'阅读画布 · ')+endingHere()?.name);
      case 'knight':return key+(session.pages.has(KNIGHT_MARK)?'再战残线骑士':'挑战残线骑士')+' · 星火衣与拳套';
      case 'clue':return key+'阅读雨洗残稿';
      case 'watchNote':return key+'查看旧灶 · 守桥人的信';
      case 'pigmentLedger':return key+'查看旧染坊 · 画工的账页';
      case 'bridge':return session.valley?.data.query.bridgeRestored ? key+'北桥已补绘 · 可通行' : key+'沿残线补绘北桥 · 免费';
      case 'ferry':return key+(session.quest.valleyChoice?'与摆渡人重逢':'与摆渡人交谈');
      case 'lamp':return key+'灯下休息 · 恢复生命与魔力';
      case 'memory':return key+'观看渡口记忆';
      default:return null;
    }
  }
  function ferryAfter(choice:ValleyChoice){
    const text=valleyFerryLines(choice);
    session.openDialogue(text.map(line=>({speaker:'摆渡人',portrait:12,text:line})));
  }
  function interactValleyStory():boolean{
    if(session.mode!=='play')return false;
    switch(target()){
      case 'valley':case 'foyer':case 'gallery':case 'deep':case 'finale':session.crossStudio();return true;
      case 'trial':case 'rematch':session.challengeStudio();return true;
      case 'ending':{
        const done=studioProgress(session.pages.has).ending,e=done??endingHere()!;
        if(!endingAvailable(e.id,session.pages.has)){
          session.addToast('补绘北桥并击败北岸守卫后再来',COLOR.cyan);return true;
        }
        const room=session.valley!.studio!.room;
        if(!done&&preview()===e.id){session.chooseEnding(e.id);return true;}
        previews.delete(room);
        const text=session.quest.valleyChoice==='lamp'?'渡口的灯照亮了第一页。':'渡口的记忆拼回了第一页。';
        session.openDialogue([{speaker:'小满',portrait:12,text:text+'第零笔画的是你。那年我擦掉你的名字，才把你藏进画册。'},
          {speaker:e.name,portrait:12,text:e.text},
          ...done?[]:[{speaker:'落笔',portrait:12,text:'再次与画布互动确认「'+e.name+'」。走开可另选，落笔后不能更改。'}]],
          done?undefined:()=>{previews.set(room,e.id);});
        return true;
      }
      case 'knight':
        if(!session.challengeKnight())present(()=>session.addToast('挑战未能开始，请稍后再试',COLOR.red));
        return true;
      case 'foyerFolio':{
        const progress=studioProgress(session.pages.has);
        session.openDialogue(foyerFolioLines({choice:session.quest.valleyChoice,puppet:progress.puppet,color:progress.color,cleared:progress.cleared,ending:progress.ending?.id}).map(text=>({speaker:'画室旧稿',portrait:12,text})));return true;
      }
      case 'clue':
        session.openDialogue(valleyClueLines(session.valley?.data.query.bridgeRestored===true).map(text=>({speaker:'雨洗残稿',portrait:12,text})));return true;
      case 'watchNote':
        session.openDialogue(valleyWatchNoteLines(session.valley?.data.query.bridgeRestored===true, session.pages.has(VALLEY_GUARD_MARK), session.quest.valleyChoice).map(text=>({speaker:'守桥人的信',portrait:12,text})));return true;
      case 'pigmentLedger':
        session.openDialogue(valleyPigmentLedgerLines(session.pages.has('seen_paper_crane'),session.pages.has('seen_lantern_wisp'),session.quest.valleyChoice).map(text=>({speaker:'画工的账页',portrait:12,text})));return true;
      case 'ferry':
        if(session.quest.valleyChoice)ferryAfter(session.quest.valleyChoice);
        else {session.motion.stop();session.mode='valley_choice';present(()=>session.audio.play('dialog'));}
        return true;
      case 'bridge':
        if(session.valley?.data.query.bridgeRestored)present(()=>session.addToast('北桥已经补绘，继续通行即可',COLOR.cyan));
        else session.repairValleyBridge();
        return true;
      case 'lamp':session.restAtValleyLamp();return true;
      case 'memory':
        session.openDialogue([{speaker:'渡口记忆',portrait:12,text:'雨前的岸边，小小的船上挂着两面蓝旗。那是回家的方向。'}]);return true;
      default:return false;
    }
  }
  function updateValleyChoice(){
    if(session.mode!=='valley_choice')return;
    const intent=valleyChoiceIntent(k=>session.pressed(k),session.input.takeClick());
    if(intent==='cancel'){session.mode='play';return;}
    if(intent)session.commitValleyChoice(intent);
  }
  function commitValleyChoice(choice:ValleyChoice):boolean{
    if(!session.valley||session.mode!=='valley_choice'||target()!=='ferry'||session.activeSlot===null||
      !session.quests.canChooseValley(choice))return false;
    try{
      const data=session.collectSave(session.activeSlot);
      if(!session.persistSnapshot({...data,quest:{...data.quest,valleyChoice:choice}}))return false;
      if(!session.quests.chooseValley(choice))return false;
    }catch{return false;}
    session.mode='play';
    present(()=>session.addToast('渡口已复色 · 东南断剑可挑战',COLOR.gold));
    present(()=>session.audio.play('quest'));
    ferryAfter(choice);
    return true;
  }
  function restAtValleyLamp():boolean{
    if(session.mode!=='play'||target()!=='lamp'||session.quest.valleyChoice!=='lamp'||session.activeSlot===null)return false;
    try{
      const data=session.collectSave(session.activeSlot);
      const player={...data.player,hp:session.player.maxHp,mp:session.player.maxMp};
      if(!session.persistSnapshot({...data,player})){
        present(()=>session.addToast('保存失败 · 休息未生效，请重试',COLOR.red));
        return false;
      }
      session.vitals.refill();
      present(()=>session.addToast('灯下休息 · 生命与魔力已恢复',COLOR.cyan));
      return true;
    }catch{return false;}
  }
  function repairValleyBridge():boolean{
    const visit=session.valley,p=session.player;
    if(!visit||session.mode!=='play'||target()!=='bridge'||session.activeSlot===null||
      visit.data.query.bridgeRestored||session.pages.has(VALLEY_BRIDGE_MARK))return false;
    try{
      const repaired=session.prepareValley(visit.returnPos,true).data;
      const query=repaired.query;
      if(!session.areas.canRestoreValleyBridge(visit,repaired)||query.circleBlocked(p.x,p.y,6))return false;
      // Prove the entire direct crossing, not merely that the other bank is
      // reachable by the already-passable southern path.
      for(let x=query.bridgeWest.x;x<=query.bridgeEast.x;x+=TILE/2)
        if(query.circleBlocked(x,query.bridgeWest.y,6))return false;
      const save=session.collectSave(session.activeSlot);
      if(!session.persistSnapshot({...save,pages:[...(save.pages??[]),VALLEY_BRIDGE_MARK]})){
        present(()=>session.addToast('保存失败 · 断桥未改变，请重试',COLOR.red));return false;
      }
      // Both owners are prepared and committed synchronously; no scene reset,
      // teleports, resource debits or first-page sketch mutations.
      if(!session.pages.restoreValleyBridge()||!session.areas.restoreValleyBridge(visit,repaired))return false;
      const known=session.pages.has('learn_bridge');
      present(()=>session.addToast(known?'熟悉的笔触 · 北桥已补绘，可走捷径':'循着残线试笔 · 北桥已补绘，可走捷径',COLOR.gold));
      present(()=>session.audio.play('quest'));
      return true;
    }catch{
      present(()=>session.addToast('暂时无法补绘北桥 · 保留原地',COLOR.red));return false;
    }
  }
  return {chooseEnding,valleyStoryPrompt,interactValleyStory,updateValleyChoice,commitValleyChoice,restAtValleyLamp,repairValleyBridge};
}
