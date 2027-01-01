import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

const ENTER = Object.freeze({x:40,y:155,w:194,h:61});
const CANCEL = Object.freeze({x:246,y:155,w:194,h:61});
function inside(p:{x:number;y:number}|null, r:typeof ENTER|typeof CANCEL) {
  return !!p && p.x>=r.x && p.x<=r.x+r.w && p.y>=r.y && p.y<=r.y+r.h;
}
export function valleyGateIntent(pressed:(key:string)=>boolean,click:{x:number;y:number}|null) {
  if(pressed('escape')||inside(click,CANCEL))return 'cancel';
  if(pressed('enter')||pressed('1')||inside(click,ENTER))return 'enter';
  return null;
}
export function drawValleyGate(ctx:CanvasRenderingContext2D,a:Assets,touch:boolean) {
  ctx.fillStyle='rgba(5,7,18,0.70)';ctx.fillRect(0,0,W,H);
  drawPanel(ctx,a.panel,20,20,440,230);
  drawText(ctx,'星界传送门 · 翻到下一页',W/2,34,16,COLOR.gold,'center',800);
  drawText(ctx,'失色河谷',W/2,67,22,COLOR.cyan,'center',800);
  drawText(ctx,'雨洗去了河谷的颜色，东岸有人在等待。',W/2,102,11,COLOR.text,'center');
  drawText(ctx,'离开期间，第一页时间暂停；可从返程门回家。',W/2,121,10,COLOR.textDim,'center');
  drawInnerBox(ctx,ENTER.x,ENTER.y,ENTER.w,ENTER.h,0.88);
  drawInnerBox(ctx,CANCEL.x,CANCEL.y,CANCEL.w,CANCEL.h,0.88);
  drawText(ctx,'进入失色河谷',ENTER.x+ENTER.w/2,168,13,COLOR.cyan,'center',700);
  drawText(ctx,touch?'点按进入':'Enter / 1',ENTER.x+ENTER.w/2,191,10,COLOR.textDim,'center');
  drawText(ctx,'先留在这一页',CANCEL.x+CANCEL.w/2,168,13,COLOR.gold,'center',700);
  drawText(ctx,touch?'点按取消':'Esc',CANCEL.x+CANCEL.w/2,191,10,COLOR.textDim,'center');
  drawText(ctx,'不会消耗铜币或墨。',W/2,229,10,COLOR.textDim,'center');
}
