import type { InteriorTarget } from './interior-target-types';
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
 c:CanvasRenderingContext2D,focus:InteriorTarget|null|undefined,art:string,x:number,y:number,s:number,t:number,
):boolean{
 if(!focus)return false;
 const kind=interiorFocusMaterial(focus,art); if(!kind)return false;
 const line=(dx:number,dy:number,w:number,h=1)=>c.fillRect(Math.round((x+dx*s)*2)/2,Math.round((y+dy*s)*2)/2,w*s,h*s);
 c.save();c.fillStyle='#ffe2a0';c.globalAlpha=.80+.10*Math.sin(t*4);
 // Each primary cue follows a short real material edge, never a foot circle,
 // arrow, new label or persistent glow.
 switch(kind){
  case 'counter':line(-7,-5,14);line(-7,-6,2);break;
  case 'soup':{
   // A little steam from the soup already on the actual serving tray. No
   // second prompt and no sparkle implying a table can be interacted with.
   const p=(t*.85)%1;c.globalAlpha=.48*Math.sin(Math.PI*p);
   c.fillStyle='#f4e6cf';line(-6+Math.sin(p*4),-12-p*4,1,2);line(-5,-11-p*4,1,1);
   break;
  }
  case 'bell':line(-2,-8,4);line(1,-9,1);break;
  case 'paper':{
   line(8,-9,5);
   // A tiny paper edge lifts on the existing notice board, not a new note.
   const flip=Math.round((Math.sin(t*3.4)+1)*.8);
   c.fillStyle='#8f6d49';c.globalAlpha=.6;line(8,-14,3,2);
   c.fillStyle='#f5dbad';c.globalAlpha=.96;line(8,-15-flip,3);line(9,-14-flip,2);
   break;
  }
  case 'metal':line(-6,-7,9);line(-6,-8,2);break;
  case 'book':line(2,-9,6);line(7,-10,1);break;
  case 'exit':line(-7,1,14);line(-7,2,2);line(5,2,2);break;
 }
 c.restore();return true;
}
