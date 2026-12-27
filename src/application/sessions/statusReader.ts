import type { Game } from './game';

function readStatus(game:Game){
  const h=game.buildHud();
  // Announce bearing changes without interrupting the player at each tile.
  const portal = h.valleyDirection && '第二章星界传送门 ' + h.valleyDirection.split(' ')[0];
  return [portal,h.questTitle,...h.questLines,h.prompt,'生命 '+h.hp,'魔力 '+h.mp,h.territoryLine,h.tideLine,
    game.toasts[0]?.text,...(h.skillSlots??[]).map(s=>s.name+(s.locked?'未解锁':s.cd>0?'冷却':'就绪'))].filter(Boolean).join('。');
}

export function statusReader(summary:HTMLElement){
  summary.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
  summary.setAttribute('aria-live','polite');
  let summaryTime=0;
  function update(now:number,game:Game){
    if(now>summaryTime){
      summaryTime=now+800;
      const text=game.mode==='play'?readStatus(game):'';
      if(text!==summary.textContent)summary.textContent=text;
    }
  }
  return Object.freeze({update,remove:()=>summary.remove()});
}
