import {creditAt,daylight,paintCredit} from '../../../src/scenes/index.ts';
export function rehearseCredit(game,assets,scene){
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=810;
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:9999';
  document.body.append(canvas);
  const c=canvas.getContext('2d');
  c.scale(3,3);
  let now=creditAt(0);
  const arrival={...scene,update(){},render(){},effects(...args){if(now.t<4)scene.effects(...args)},
    stage:scene.stage};
  function seek(frame,zoom){
    now=creditAt(frame);
    const {shot,t,line,charT}=now;
    scene.state.creditFrame=frame;
    c.clearRect(0,0,480,270);
    game.hours=daylight(now);
    paintCredit(c,assets,now,zoom);
  }
  return {canvas,arrival,seek};
}
