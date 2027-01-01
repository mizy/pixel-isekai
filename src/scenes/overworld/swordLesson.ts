import { drawSkin, paintBladeTrail, sampleActorRig, type FramePose } from '../../animation';
import { CAST_CELL, type Assets } from '../../assets';
import type { DialogueState } from '../../data';
import { drawDialogue } from '../../ui';

type Canvas = CanvasRenderingContext2D;
type Role = 'master' | 'pupil';

// Front elevations of the same forge props used in the walkable room.
function forge(c:Canvas,a:Assets,t:number) {
  const art=a.roomArt?.['morningstar-smithy'];
  function prop(id:string,x:number,y:number,w:number,h:number) {
    const img=art?.['smithy_'+id]?.img;
    if(img)c.drawImage(img,x-w/2,y-h,w,h);
  }
  function rect(color:string,x:number,y:number,w:number,h:number){
    c.fillStyle=color;c.fillRect(x,y,w,h);
  }
  function glow(x:number,y:number,r:number,color:string){
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color);light.addColorStop(1,'transparent');
    c.fillStyle=light;c.fillRect(x-r,y-r,2*r,2*r);
  }
  rect('#201c29',-120,-160,720,540);
  for(let row=-4;row<10;row++){
    for(let col=-4;col<16;col++){
      const x=col*40+(row%2)*20,y=row*13;
      rect(['#473643','#403444','#493942'][Math.abs(col*7+row*5)%3],x,y,39,12);
      rect('#5b4850',x+1,y,37,1);
      rect('#312733',x+2,y+10,36,2);
    }
  }
  for(const x of [-52,60,164,316,420,532]){
    rect('#211b28',x-9,-60,19,190);
    rect('#663e35',x-6,-60,11,190);
    rect('#91604a',x-6,-60,2,190);
    for(const y of [22,106,116]){
      rect('#292637',x-8,y,17,7);rect('#78717b',x-7,y,15,1);
      rect('#aa9483',x-2,y+2,2,2);
    }
  }
  rect('#281d29',-120,0,720,14);
  rect('#744533',-120,1,720,8);
  rect('#583838',-120,126,720,235);
  for(let y=126;y<350;y+=Math.floor((y-126)*.16)+6) {
    rect('#352331',-120,y,720,2);
    rect('#946049',-120,y+2,720,1);
    for(let x=-120;x<600;x+=41)rect('#71453e',x+y%29,y+4,23,1);
  }
  prop('v2_tool_rack',27,81,58,52);
  prop('v2_workbench',17,133,91,54);
  prop('iron_ingots',26,85,41,25);
  prop('charcoal_bin',445,132,50,43);
  prop('water_barrel',489,136,49,56);
  prop('anvil_sign',458,74,58,61);
  prop('v2_hearth',240,134,124,126);
  prop('v2_anvil',290,137,56,50);
  prop('v2_bellows',193,133,44,32);
  rect('#11152b60',-120,-160,720,540);
  const flicker=3*Math.sin(7*t)+2*Math.sin(13*t);
  glow(240,108,112+flicker,'#ff762eb0');
  glow(240,111,27+flicker,'#ffcd59c0');
  for(const x of [60,420]){
    prop('copper_lantern',x,57,23,39);
    glow(x,43,74+flicker,'#ffab4988');
  }
  for(let i=0;i<22;i++){
    const p=(i*.47+t*(.38+i%5*.04))%1;
    rect(p<.6?'#ffcd78':'#f0793c',Math.floor(240+16*Math.sin(i*7+p*3)),Math.floor(113-p*44),1,2);
  }
}

export function paintSwordLesson(c:Canvas,a:Assets,d:DialogueState,touch=false,zoom=false,wardrobe?:readonly (string|undefined)[]) {
  const shot=d.lines[d.index]?.lesson;
  if(!shot)return;
  const t=d.charT,clock=d.lines.slice(0,d.index).reduce((n,l)=>n+(l.lesson?.duration??0),t);
  c.save();c.resetTransform();c.fillStyle='#100e19';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();
  c.save();c.imageSmoothingEnabled=false;
  const focus=shot.focus==='both'?240:shot.focus==='master'?155:325;
  const k=zoom?(focus===240?1.26:1.68):focus===240?1:1.17+.04*Math.min(1,t/shot.duration);
  c.translate(240,zoom?233:151);c.scale(k,k);c.translate(-focus,-151);
  forge(c,a,clock);
  // The first stumble is the cue for the chalk mark. Follow the lesson clock even when scrubbing.
  const mistake=d.lines.findIndex(line=>line.lesson?.cuts.some(cut=>cut[4]));
  if(mistake>=0&&d.index>mistake){
    const start=d.lines.slice(0,mistake+1).reduce((n,l)=>n+(l.lesson?.duration??0),0);
    const sun=326-19*Math.min(12,Math.max(0,clock-start-8));
    c.save();
    c.fillStyle='#ffd27835';
    c.beginPath();c.moveTo(sun-92,107);c.lineTo(sun-20,107);
    c.lineTo(sun+94,174);c.lineTo(sun+8,174);c.fill();
    for(let i=0;i<16;i++){
      c.fillStyle=i%4?'#ffeec9cc':'#ffeec97c';
      c.fillRect(332-i*.35,143+i,3+i%2,1);
    }
    c.restore();
  }
  const pupil=d.lines.find(line=>line.portrait!==1)?.portrait??16;
  function actor(who:Role,x:number){
    const master=who==='master';
    const cut=shot?.cuts.find(([role,,start,length])=>role===who&&t>=start&&t<start+length);
    const pose:FramePose={dir:master?'right':'left',phase:0,time:clock,stride:0,moving:false,
      wardrobe:master?undefined:wardrobe,weapon:'apprentice_sword',stage:cut?.[1],strike:cut?2*(t-cut[2])/cut[3]-1:undefined,
      swordForm:cut?.[4]?'stumble':undefined};
    const cell=CAST_CELL[master?1:pupil];
    const live=a.actors&&sampleActorRig(a.actors,cell,pose,{x,y:151},master?3.6:3.2)?.live;
    if(!live)return;
    for(const r of [38,28,19]){
      c.fillStyle='#150d2099';c.beginPath();c.ellipse(x,151,r,r*.17,0,0,Math.PI*2);c.fill();
    }
    // The side head atlas includes a sliver of shoulder at the lower left.
    const layers=master?live.layers.flatMap(layer=>{
      if(layer.name!=='head')return layer;
      const part=layer.part;
      const top=part.height-5;
      return [{...layer,part:{...part,height:top}},
        {...layer,part:{...part,x:part.x+13,y:part.y+top,width:part.width-13,height:5,
          pivotX:part.pivotX-13,pivotY:part.pivotY-top}}];
    }):live.layers;
    drawSkin(c,{...live,layers});
    if(cut)paintBladeTrail(c,live,'#ffe9af');
  }
  if(shot.focus!=='pupil')actor('master',116);
  if(shot.focus!=='master')actor('pupil',364);
  c.restore();
  const shade=c.createRadialGradient(240,95,100,240,95,310);
  shade.addColorStop(0,'#130f2000');shade.addColorStop(1,'#09091aad');
  c.save();c.fillStyle=shade;c.fillRect(-120,-80,720,440);c.restore();
  if(!zoom)drawDialogue(c,a,d,clock,touch,'auto',wardrobe);
}
