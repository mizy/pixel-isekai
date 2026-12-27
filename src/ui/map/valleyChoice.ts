import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';
const LAMP=Object.freeze({x:40,y:88,w:400,h:55});
const MEMORY=Object.freeze({x:40,y:151,w:400,h:55});
const LATER=Object.freeze({x:40,y:214,w:400,h:40});
function inRect(p:{x:number;y:number}|null,r:typeof LAMP|typeof MEMORY|typeof LATER){
  return !!p&&p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;
}
export function valleyChoiceIntent(pressed:(key:string)=>boolean,click:{x:number;y:number}|null){
  if(pressed('escape')||inRect(click,LATER))return 'cancel';
  if(pressed('1')||inRect(click,LAMP))return 'lamp';
  if(pressed('2')||inRect(click,MEMORY))return 'memory';
  return null;
}
export function drawValleyChoice(ctx:CanvasRenderingContext2D,a:Assets,touch:boolean,saveFailed:boolean){
  ctx.fillStyle='rgba(5,7,18,0.75)';ctx.fillRect(0,0,W,H);
  drawPanel(ctx,a.panel,20,7,440,260);
  drawText(ctx,'失色河谷 · 最后一笔',W/2,18,17,COLOR.gold,'center',800);
  drawText(ctx,'摆渡人：「雨冲走了颜色，我还记得对岸有人等我。」',W/2,45,11,COLOR.text,'center');
  drawText(ctx,'纸里只够留下一笔。你想把什么画回来？',W/2,64,11,COLOR.textDim,'center');
  drawInnerBox(ctx,LAMP.x,LAMP.y,LAMP.w,LAMP.h,.9);
  ctx.strokeStyle='#e3b361';ctx.strokeRect(LAMP.x,LAMP.y,LAMP.w,LAMP.h);
  drawText(ctx,(touch?'':'[1] ')+'画回灯火',LAMP.x+12,LAMP.y+8,14,'#f7ce77','left',800);
  drawText(ctx,'让夜路有光。在这里可以免费恢复生命和魔力。',LAMP.x+12,LAMP.y+32,10,COLOR.text);
  drawInnerBox(ctx,MEMORY.x,MEMORY.y,MEMORY.w,MEMORY.h,.9);
  ctx.strokeStyle='#85d6df';ctx.strokeRect(MEMORY.x,MEMORY.y,MEMORY.w,MEMORY.h);
  drawText(ctx,(touch?'':'[2] ')+'画回渡口的记忆',MEMORY.x+12,MEMORY.y+8,14,'#a5eefa','left',800);
  drawText(ctx,'让摆渡人记起归途，留下永不褪色的渡船与蓝旗。',MEMORY.x+12,MEMORY.y+32,10,COLOR.text);
  drawInnerBox(ctx,LATER.x,LATER.y,LATER.w,LATER.h,.8);
  drawText(ctx,saveFailed?'保存失败，选择未提交 · 可以重试':'稍后决定'+(touch?'':' [Esc]'),W/2,LATER.y+5,11,saveFailed?'#ffb4a5':COLOR.text,'center',700);
  drawText(ctx,'不消耗墨或道具；选择成功保存后不可重选',W/2,LATER.y+24,9,COLOR.textDim,'center');
}
