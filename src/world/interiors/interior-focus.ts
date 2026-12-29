import type { InteriorTarget } from './interior-target-types';
import { paintSteamTexture, paintInteriorMaterialTexture, type InteriorTexture } from './interior-texture-effects';
export function interiorFocusMaterial(focus:InteriorTarget|null|undefined,art:string){
 return focus==='rosa'&&art==='bar_counter'?'counter':
  focus==='rosa'&&art==='tavern_serving_tray'?'soup':
  focus==='mira'&&art==='guild_v2_desk_bell'?'bell':
  focus==='board'&&art==='guild_v2_notice_board'?'paper':
  focus==='anvil'&&art==='smithy_v2_hearth'?'metal':
  focus==='luna'&&art==='tower_v2_open_tome'?'book':
  focus==='exit'&&art==='door_threshold'?'exit':null;

}


/** Cosmetic material feedback attached to the ORIGINAL object. A focus is a
 * caller's immutable local target value, not state, interaction, or hit area. */
export function paintInteriorFocus(
 c:CanvasRenderingContext2D,focus:InteriorTarget|null|undefined,art:string,x:number,y:number,s:number,t:number,source?:InteriorTexture,steam?:InteriorTexture,
):boolean{
 if(!focus)return false;
 const kind=interiorFocusMaterial(focus,art); if(!kind)return false;
 const line=(dx:number,dy:number,w:number,h=1)=>c.fillRect(Math.round((x+dx*s)*2)/2,Math.round((y+dy*s)*2)/2,w*s,h*s);
 c.save();c.fillStyle='#ffe2a0';c.globalAlpha=.80+.10*Math.sin(t*4);
 // Each primary cue follows a short real material edge, never a foot circle,
 // arrow, new label or persistent glow.
 switch(kind){
  case 'counter':line(-7,-5,14);line(-7,-6,2);break;
  case 'soup':paintSteamTexture(c,steam,x-5*s,y-8*s,s,t,false);break;
  case 'bell':line(-2,-8,4);line(1,-9,1);break;
  case 'paper':line(8,-9,5);paintInteriorMaterialTexture(c,source,x,y,s,[34,31,5,5],t,'paper');break;
  case 'metal':line(-6,-7,9);line(-6,-8,2);break;
  case 'book':line(2,-9,6);line(7,-10,1);break;
  case 'exit':line(-7,1,14);line(-7,2,2);line(5,2,2);break;
 }
 c.restore();return true;
}
