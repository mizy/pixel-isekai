import { movementCollision } from '../collision/tiles';
import { MOON_DEER_ART_LAYOUT as room } from './moon-deer-art';

// Feet occupy the base of each sprite. Upper edges are deliberately walk-behind.
const bases: Readonly<Record<string, readonly [number,number]>> = Object.freeze({
  tavern_firewood_basket:[25,14], tavern_soup_cauldron:[31,22],
  tavern_prep_table:[48,19], tavern_barrel_rack:[40,21],
  round_table:[39,22], chair_front:[17,13], bar_counter:[96,23],
  tavern_ingredient_sacks:[23,15], tavern_traveler_pack:[21,12], flower_planter:[19,12],
});

export function createMoonDeerRoom() {
  const [width,height]=room.canvasSize, [left,top,w,h]=room.floor;
  const obstacles=room.props.map(({id,at:[x,y],scale=1})=>{
    const [span,depth]=bases[id];
    return {x,y,half:span*scale/2,depth:depth*scale};
  });
  for(const [x,y] of Object.values(room.actors)) obstacles.push({x,y:y+3,half:6,depth:9});
  const collision=movementCollision((x,y)=>
    !(x>=left+5 && x<left+w-5 && y>=top && y<top+h) ||
    obstacles.some(o=>Math.abs(x-o.x)<=o.half && y>=o.y-o.depth && y<=o.y)
  );
  function target(p:Readonly<{x:number;y:number}>) {
    const {at:[dx,dy],width:span}=room.door;
    if(Math.abs(p.x-dx)<=span/2 && p.y>=dy-14)return 'exit';
    const [sx,sy]=room.service,[px,py]=room.actors.pip;
    if(p.y>=sy-13 && Math.hypot(p.x-sx,p.y-sy)<=27)return 'rosa';
    if(Math.hypot(p.x-px,p.y-py)<=24)return 'pip';
    return null;
  }
  const entry=Object.freeze({x:room.entry[0],y:room.entry[1]});
  return Object.freeze({width,height,entry,...collision,target});
}
