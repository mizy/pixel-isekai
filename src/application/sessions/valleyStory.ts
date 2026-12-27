import { COLOR, TILE, VALLEY, type ValleyChoice } from '../../data';
import { valleyChoiceIntent } from '../../ui';
import { present } from './battleFeedback';
import { sessionPort } from './ports';

export const valleyStoryPort=sessionPort(
  ['valley','quest','quests','player','activeSlot','input','pressed','collectSave','persistSnapshot',
    'openDialogue','commitValleyChoice','restAtValleyLamp','motion','vitals','audio','addToast'],
  ['mode'],
);
export function createValleyStory(session:ReturnType<typeof valleyStoryPort>){
  const near=(loc:Readonly<{tx:number;tz:number}>,radius=28)=>
    Math.hypot(session.player.x-(loc.tx+.5)*TILE,session.player.y-(loc.tz+.5)*TILE)<radius;
  function target(){
    if(!session.valley)return null;
    if(near(VALLEY.destination,34))return 'ferry';
    if(session.quest.valleyChoice==='lamp'&&near(VALLEY.lamp,30))return 'lamp';
    if(session.quest.valleyChoice==='memory'&&near(VALLEY.memory,30))return 'memory';
    if(near(VALLEY.clue,26))return 'clue';
    return null;
  }
  function valleyStoryPrompt():string|null{
    const key=session.input.touchMode?'':'[E] ';
    switch(target()){
      case 'clue':return key+'阅读雨洗残稿';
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
          {speaker:'雨洗残稿',portrait:12,text:'北边的桥断了。南侧灰石路仍能渡河；金色地图点标着渡口。'},
          {speaker:'雨洗残稿',portrait:12,text:'纸里还有最后一笔颜色，不需要晨星镇的墨。把它留给对岸的人。'}]);return true;
      case 'ferry':
        if(session.quest.valleyChoice)ferryAfter(session.quest.valleyChoice);
        else {session.motion.stop();session.mode='valley_choice';present(()=>session.audio.play('dialog'));}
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
  return {valleyStoryPrompt,interactValleyStory,updateValleyChoice,commitValleyChoice,restAtValleyLamp};
}
