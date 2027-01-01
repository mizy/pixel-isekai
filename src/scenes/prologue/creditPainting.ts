import {creditLocation} from './creditStory';
import type { creditAt } from './creditStory';
import { drawActor,guildVisitors,paintRoomActor,roomActivity } from '../../animation';
import { CAST_CELL,type Assets } from '../../assets';
import { INTERIOR_ART_LAYOUTS,paintInteriorArt,type InteriorArtActor } from '../../world';
import { drawDialogue } from '../../ui';
type Frame=ReturnType<typeof creditAt>;
const ease=(x:number)=>{const v=Math.min(1,Math.max(0,x));return v*v*(3-2*v)};
export function paintCredit(c:CanvasRenderingContext2D,assets:Assets,now:Frame,zoom=false,touch=false){
  const bread=assets.roomArt?.['moon-deer-tavern']?.tavern_bread_basket?.img;
  const bakery={...assets,portraitsHd:{...assets.portraitsHd,'scene-12':bread??assets.portraitsHd['scene-12']}};
  function room(zoom:boolean){
    const {t,shot,elapsed}=now,inn=creditLocation(shot)==='indoor';
    const id=inn?'moon-deer-tavern':'morningstar-guild';
    const layout=INTERIOR_ART_LAYOUTS[id],who=inn?'rosa':'mira';
    const [x,y]=inn?INTERIOR_ART_LAYOUTS['moon-deer-tavern'].actors.rosa:INTERIOR_ART_LAYOUTS['morningstar-guild'].actors.mira;
    const walk=shot==='door'?0:shot==='inn'?Math.min(1,elapsed/3.6):shot==='job'?ease(elapsed/1.6):1;
    const player={x:x-10,y:y+47};
    if(inn){
      player.x+=(layout.entry[0]-player.x)*(1-walk);
      player.y+=(layout.entry[1]-player.y)*(1-walk);
    }else player.y+=22*(1-walk);
    const gestures:Record<string,[string,number]>={
      inn:['hunger',5.36],wood:['nod',7.84],route:['lower',4.4],job:['lower',7.68],
      risk:['lower',7.88],terms:['nod',9.36],work:['nod',4.4],paper:['nod',12.8],coin:['lower',7.24],promise:['lower',6.92],
    };
    const motion:[string,number]=shot==='promise'&&elapsed>=13?['nod',13]:gestures[shot];
    const customClip=motion&&elapsed>=motion[1]&&elapsed<motion[1]+2?
      {id:motion[0],seconds:elapsed-motion[1]}:undefined;
    const activity=roomActivity(who,inn?shot==='inn'&&elapsed<6:shot==='sign');
    const actors:InteriorArtActor[]=[{x,y,paint:ctx=>{
      if(paintRoomActor(ctx,assets.actors,who,activity,t,x,y))return;
      drawActor(ctx,CAST_CELL[inn?5:8],x,y,{sheets:assets.actors,dir:'down',time:t,phase:0,moving:false,stride:0},.85);
    }},{...player,paint:ctx=>drawActor(ctx,CAST_CELL[16],player.x,player.y,{
      dir:inn&&walk<.94?'right':'up',time:t,moving:walk<1&&shot!=='door',phase:0,stride:inn?walk*38:t*10,sheets:assets.actors,customClip},.85)}];
    if(shot==='pay'){
      const depart=ease((elapsed-2.8)/3);
      const fx=x+18+60*depart,fy=y+46+12*depart;
      actors.push({x:fx,y:fy,paint:ctx=>drawActor(ctx,11,fx,fy,{
        dir:depart?'right':'up',moving:depart>0&&depart<1,stride:elapsed*10,
        time:t,phase:0,sheets:assets.actors},.85)});
    }
    if(!inn)actors.push(...guildVisitors(assets.actors,t,player));
    c.save();
    c.fillStyle='#100e18';c.fillRect(0,0,480,270);
    const close=['wood','fare','terms','coin','promise'].includes(shot);
    const scale=zoom?2.12:close?1.98+.08*ease(elapsed/5):1.85;
    // The tavern counter is close to the right wall. Keep the lens inside the room.
    const centerX=inn?Math.min(x-9,layout.floor[0]+layout.floor[2]-240/scale):x-9;
    c.translate(240,inn?95-(1-walk)*40:95);c.scale(scale,scale);c.translate(-centerX,-y-12);
    if(assets.roomArt?.[id])paintInteriorArt(c,assets.roomArt[id],layout,actors,{time:t,receptionNear:false,focus:null,player,animate:true},assets.guild);
    c.restore();
  }
    const {shot,t,line,charT}=now;
    if(creditLocation(shot)!=='town')room(zoom);
    if(shot==='door'){
      c.fillStyle='rgba(20,14,23,.3)';c.fillRect(0,0,480,270);
    }
    if(['register','drawing','sketch','wage','sign'].includes(shot))insert(c,now,zoom);
    if(line)drawDialogue(c,line.speaker==='面包师'?bakery:assets,{lines:[line],index:0,charT},t,touch,'auto');
    const cut=['fountain','register','lamps','wood','work','hire','wage','sketch','drawing','lead','pay','promise'].includes(shot);
    const fade=cut?.85*(1-ease(now.remaining/.36)):0;
    c.fillStyle='rgba(9,8,19,'+fade+')';c.fillRect(0,0,480,270);

}

// Inserts are drawn from absolute time, including the returning coin and the signature.
function insert(c:CanvasRenderingContext2D,{shot,elapsed:e}:Frame,zoom:boolean){
  const sketch=shot==='sketch',drawing=shot==='drawing',wage=shot==='wage',sign=shot==='sign';
  c.save();
  c.fillStyle='#10091bc4';c.fillRect(0,0,480,270);
  c.translate(240,88+(drawing?ease((e-13)/1.4)*12:0));
  const scale=(zoom?1.13:1)+.025*ease(e/6);
  c.scale(scale,scale);c.rotate(-.04);
  const box=(x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const disc=(x:number,y:number,r:number,color:string)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()};
  const stroke=(points:number[][],color:string,width=1)=>{
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    c.lineJoin='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();
  };
  const ink='#49312a';
  box(-124,-63,248,136,'#211623');box(-124,-67,248,136,'#803e2d');
  box(-119,-63,238,126,'#bc8552');box(-117,-62,234,123,'#efcd91');
  box(-109,-54,218,107,'#bb8650');box(-108,-53,216,105,'#f4d9a2');
  if(drawing||sketch){
    const progress=sketch?ease(e/5):1;
    c.save();c.beginPath();c.rect(-100,-53,202*progress,102);c.clip();
    stroke([[51,-27],[49,-46],[58,-47],[61,-17]],ink,2);
    for(const [x,y] of [[-92,2],[-46,-14],[1,3],[50,-5]]){
      stroke([[x,35],[x,y],[x+20,y-26],[x+40,y],[x+40,35],[x,35],[x,y],[x+40,y]],ink);
      for(let i=0;i<5;i++)stroke([[x+4*i,y-i*5],[x+40-i*4,y-i*5]],'#906849',.6);
      box(x+6,y+6,7,9,ink);box(x+24,y+6,8,29-y,ink);
    }
    stroke([[-96,41],[-34,41],[-33,35],[-12,35],[-11,41],[96,41]],ink);
    c.restore();
    if(sketch&&e<5.5){
      const tip=-100+202*progress,top=Math.cos(progress*29)*32;
      stroke([[tip,top],[tip+36,top-56]],'#302831',5);
      stroke([[tip+5,top-9],[tip+33,top-53]],'#554c50',1);
    }
    if(drawing&&e>11.5)for(let i=0;i<2;i++){
      c.save();c.translate(32+i*31,-105+ease((e-11.5-i*.55)/1.5)*104+i*20);c.rotate(-.4);
      disc(0,4,23,'#5f332b');disc(0,0,23,'#b66930');disc(-1,-3,20,'#e8a84b');
      for(const x of [-10,0,10])stroke([[x-2,-13],[x+2,5]],'#ffe3a0',3);
      c.restore();
    }
  }else{
    c.font='bold 13px serif';c.fillStyle=ink;
    c.fillText(sign?'预支　　二十枚铜币':wage?'卸货　　三枚铜币':'值勤簿　街口',-94,-30);
    for(let j=0;j<(wage?2:3);j++){
      box(-95,-4+20*j,190,.6,'#a87851');
      for(let i=0;i<15;i++)box(-90+i*4,-10+j*20+Math.sin(i*9+j)*2,3,2+i%3,'#784735');
    }
    if(wage){
      stroke([[75,-19],[82,-12],[93,-24]],'#873925',2);
      stroke(Array.from({length:71},(_,i)=>[-86+i+Math.sin(i*.45)*4,40+Math.cos(i*.38)*(9-i*.1)]),ink,1.4);
      for(let i=0;i<4;i++){
        const x=-4+i*24,y=25+80*(1-ease((e-i*.18)/1.2))-(i===3?ease((e-6.4)/1.4)*70:0);
        disc(x,y+2,11,'#733325');disc(x,y,11,'#d68341');disc(x,y,8,'#b6532f');disc(x,y-1,6,'#f5ac55');
        box(x-2,y-3,4,4,'#733325');
      }
    }else{
      if(sign||e>9.6){
        for(let i=0;i<6;i++)stroke(Array.from({length:18},(_,j)=>[32+Math.cos(j*.36)*(4+i),-8+Math.sin(j*.36)*(6+i)]),'#b14332',.65);
      }
      if(sign){
        const n=Math.round(ease((e-.5)/2.8)*70);
        const path=Array.from({length:n+1},(_,i)=>[6+i+Math.sin(i*.45)*4,27+Math.cos(i*.38)*(11-i*.12)]);
        stroke(path,ink,1.4);
        if(n<70){const [x,y]=path[n];stroke([[x,y],[x+41,y-73]],ink,4);stroke([[x+4,y-7],[x+9,y-16]],'#e2a344',4)}
      }
    }
  }
  c.restore();
}
