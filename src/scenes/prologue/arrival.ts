import {creditAt,creditFilm,creditStart} from './creditStory';
import {streetStage} from './creditStreet';
import {paintCredit} from './creditPainting';
import {drawText} from '../../ui';
import type {Input} from '../../input';
import type {World} from '../../world';
import type {Assets} from '../../assets';
import {H} from '../../data';

export function createArrival(_world:World,checkpoint='fall',frame?:number){
  const s={checkpoint:'fall' as const,creditFrame:Math.max(0,Math.min(creditFilm.end-1,frame??creditStart(checkpoint)??0)),hold:0,confirm:0,
    get t(){return this.creditFrame/25}};
  function update(dt:number,input:Input,height:number){
    const tap=input.takeClick();
    const y=tap?tap.y+(height-H)/2:0;
    const skipTap=tap&&tap.x>=376&&y>=0&&y<=36;
    const accept=input.wasPressed('e')||input.wasPressed('enter')||input.wasPressed('space');
    s.hold=input.isDown('escape')?s.hold+dt:0;
    s.confirm=Math.max(0,s.confirm-dt);
    const skip=s.hold>=1||(skipTap&&s.confirm>0);
    if(skipTap)s.confirm=2;
    if(skip){s.hold=0;s.confirm=0}
    const before=creditAt(s.creditFrame);
    if(skip)return 'finish';
    const next=creditFilm.chapters[before.index+1]?.[0]??creditFilm.end;
    const advance=accept||!!tap&&!skipTap;
    s.creditFrame=advance?next:s.creditFrame+dt*25;
    if(s.creditFrame>=creditFilm.end)return 'finish';

    const after=creditAt(s.creditFrame);
    if(after.index!==before.index)return 'save';
    if(before.t<.7&&after.t>=.7)return 'arrival';
    if(before.t<2.9&&after.t>=2.9)return 'land';
    if(after.shot==='inn'&&before.elapsed<5&&after.elapsed>=5)return 'stomach';
  }
  function render(c:CanvasRenderingContext2D,a:Assets,touch:boolean,height:number=H){
    const now=creditAt(s.creditFrame);
    c.save();
    c.translate(0,(height-270)/2);
    paintCredit(c,a,now,false,touch);
    c.fillStyle='#111329cc';c.fillRect(375,4,102,26);
    drawText(c,s.confirm?'再点一次跳过':touch?'点画面下一镜 · 跳过':'E 下一镜 · 长按 Esc',426,12,9,'#fff8e4','center',700);
    c.fillStyle='#ffe58b';c.fillRect(375,30,102*s.hold,2);
    c.restore();
  };
  function effects(c:CanvasRenderingContext2D,x:number,y:number){
  const t=s.t;
  if(t>=4)return;
  c.save();c.translate(-x,-y);
  if(t>1&&t<4){
    const r=28*Math.sin(Math.PI*(t-1)/3);
    c.fillStyle='#fffde4';c.shadowColor='#b6faff';c.shadowBlur=22;
    c.fillRect(2568-r,2512,r*2,3);
    c.shadowBlur=0;
    for(let i=0;i<36;i++){
      const k=(i*.31+t*.7)%1;
      c.fillStyle=i%2?'#fffde4':'#a4ffff';
      c.fillRect(2568+r*Math.sin(i*9),2512+k*85,1,2);
    }
  }
  if(t>2.9&&t<4){
    const u=(t-2.9)/1.1;
    c.fillStyle='#232347';c.globalAlpha=1-u;
    for(let i=0;i<30;i++)c.fillRect(2568+u*42*Math.cos(i),2615+u*12*Math.sin(i)-18*u*(1-u),3,3);
    c.globalAlpha=1;
  }
  c.restore();
  }
  function stage(){return streetStage(creditAt(s.creditFrame))}
  function caption(){
    const now=creditAt(s.creditFrame);
    return now.line&&{...now.line,elapsed:now.charT};
  }
  return {state:s,update,stage,render,effects,caption};
}
