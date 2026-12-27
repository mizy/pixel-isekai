import { COLOR, TILE, VALLEY, VALLEY_BRIDGE_MARK, type ValleyChoice } from '../../data';
import { valleyChoiceIntent } from '../../ui';
import { present } from './battleFeedback';
import { sessionPort } from './ports';

export const valleyStoryPort=sessionPort(
  ['valley','areas','pages','prepareValley','repairValleyBridge','quest','quests','player','activeSlot','input','pressed','collectSave','persistSnapshot',
    'openDialogue','commitValleyChoice','restAtValleyLamp','motion','vitals','audio','addToast'],
  ['mode'],
);
export function createValleyStory(session:ReturnType<typeof valleyStoryPort>){
  const near=(loc:Readonly<{tx:number;tz:number}>,radius=28)=>
    Math.hypot(session.player.x-(loc.tx+.5)*TILE,session.player.y-(loc.tz+.5)*TILE)<radius;
  function target(){
    if(!session.valley)return null;
    if(near(VALLEY.destination,34))return 'ferry';
    if(near(VALLEY.bridgeWest,27)||near(VALLEY.bridgeEast,27))return 'bridge';
    if(session.quest.valleyChoice==='lamp'&&near(VALLEY.lamp,30))return 'lamp';
    if(session.quest.valleyChoice==='memory'&&near(VALLEY.memory,30))return 'memory';
    if(near(VALLEY.clue,26))return 'clue';
    return null;
  }
  function valleyStoryPrompt():string|null{
    const key=session.input.touchMode?'':'[E] ';
    switch(target()){
      case 'clue':return key+'阅读雨洗残稿';
      case 'bridge':return session.valley?.data.query.bridgeRestored ? key+'北桥已补绘 · 可通行' : key+'沿残线补绘北桥 · 免费';
      case 'ferry':return key+(session.quest.valleyChoice?'与摆渡人重逢':'与摆渡人交谈');
      case 'lamp':return key+'灯下休息 · 恢复生命与魔力';
      case 'memory':return key+'观看渡口记忆';
      default:return null;
    }
  }
  function ferryAfter(choice:ValleyChoice){
    const text=choice==='lamp'
      ? ['灯亮了。它不必照亮整条河，只要有人走夜路时，知道前面有温暖。','我会守着它。累了就回来，落笔的人也需要休息。']
      : ['原来岸上等我的人，是小时候的我自己。我们从来没有真正告别。','这张渡口的记忆不再褪色。谢谢你，让我知道这条河曾有归途。'];
    session.openDialogue(text.map(line=>({speaker:'摆渡人',portrait:12,text:line})));
  }
  function interactValleyStory():boolean{
    if(session.mode!=='play')return false;
    switch(target()){
      case 'clue':
        session.openDialogue([{speaker:'雨洗残稿',portrait:12,text:'这场雨冲去了河谷的颜色。东岸有人在等一盏灯。'},
          {speaker:'雨洗残稿',portrait:12,text:'北桥可沿残线免费补绘，但有警戒魔物。南石道安全绕行；金点是摆渡人。'},
          {speaker:'雨洗残稿',portrait:12,text:'桥的残线不耗旧墨。真正的颜色还留在纸里，把最后一笔留给对岸的人。'}]);return true;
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
    present(()=>session.addToast('第二章 · 最后一笔已落下',COLOR.gold));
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
  return {valleyStoryPrompt,interactValleyStory,updateValleyChoice,commitValleyChoice,restAtValleyLamp,repairValleyBridge};
}
