import { drawActor } from '../../animation';
import { residentCell,type Assets } from '../../assets';
import { paintCat } from '../../ui';
import { moonlit, sketches } from '../../data';
import { drawForestVineStatic } from './forest-vine-static';
import { drawFirstBridgeStatic } from './first-bridge-static';
import { drawTutorialStoneStatic } from './tutorial-stone-static';
export function paintPages(c:CanvasRenderingContext2D,cx:number,cy:number,drawn:(id:string)=>boolean,day:number,h:number,assets:Assets,t:number){
  c.save();
  c.translate(-Math.round(cx),-Math.round(cy));
  c.fillStyle='#542e37';
  c.fillRect(2646,2234,4,16);
  c.fillStyle='#fff0ac';
  c.fillRect(2637,2226,22,12);
  c.fillStyle='#a14446';
  c.fillText('家',2642,2236);
  if(!drawn('pet'))paintCat(c,2658,2248,h);
  if(moonlit(day,h)){
    for(let j=0;j<13;j++){
      c.fillStyle='#89e2ffad';
      c.fillRect(3067,895+j*16,26,14);
      c.fillStyle='#fffbd0';
      c.fillRect(3078,898+j*16,4,4);
    }
  }
  if(!drawForestVineStatic(c,assets.env,drawn('vine'),drawn('cave'))){
    c.fillStyle='#342c46';
    c.fillRect(4158,2608,84,88);
    c.fillStyle='#645575';
    c.fillRect(4166,2618,68,66);
    for(let k=0;k<28;k++){
      const px=4167+k*31%62,py=2620+k*23%60;
      c.fillStyle=k%2?'#817086':'#4c415e';
      c.fillRect(px,py,4+k%3,2);
    }
    for(const x of [4160,4232]){
      for(let k=0;k<7;k++){
        c.fillStyle='#433853';c.fillRect(x,2610+12*k,7,11);
        c.fillStyle='#756287';c.fillRect(x,2610+12*k,7,2);
      }
    }
    if(drawn('vine')){
      c.fillRect(4184,2684,32,12);
      c.fillStyle=drawn('cave')?'#8f7e86':'#ffd564';
      c.fillRect(4193,2627,14,10);
    }else for(let j=0;j<10;j++){
      c.fillStyle=j%2?'#34664a':'#518749';
      c.fillRect(4158+j*8,2608,9,81+(j%3)*5);
      for(let k=0;k<7;k++){
        const x=4158+j*8,y=2610+k*12;
        c.fillStyle='#214639';c.fillRect(x+3,y,2,12);
        c.fillStyle='#8dad50';c.fillRect(x,y,4,4);c.fillRect(x+4,y+5,4,4);
        if((k+j)%6===1){c.fillStyle='#ffda81';c.fillRect(x+2,y+4,3,3);}
      }
    }
  }
  for(const [x,y,show] of [[4424,3208,h>=22||h<4],[2680,2904,drawn('rescued')]] as const){
    if(!show)continue;
    if(Math.abs(cx-x)>1000||Math.abs(cy-y)>1000)continue;
    const vendor=x===4424;
    const cell=residentCell(assets.actors,vendor?{id:'balo',portrait:9}:{id:'tom',portrait:19});
    drawActor(c,cell,x,y,{sheets:assets.actors,dir:'down',time:t,phase:0,stride:0,moving:false},0.86);
    c.fillStyle='#ffe386';c.fillRect(x+9,y-12,5,7);
  }
  c.restore();
  for(const [i,s] of sketches.entries()){
    if(i&&!drawn('learn_'+sketches[i-1].id))continue;
    const done=drawn(s.id);
    c.save();
    c.translate(Math.round(s.x-cx),Math.round(s.y-cy));
    const box=(color:string,x:number,y:number,w:number,h:number)=>{
      c.fillStyle=color;c.fillRect(x,y,w,h);
    };
    const line='#392940',paper='#eee1bf';
    if(i===0){
      if(!drawFirstBridgeStatic(c,assets.env,done)){
        box('#423338',-37,-9,74,18);
        box('#397484',-35,-7,70,14);
        for(let j=-36;j<36;j+=6){
          for(const side of [-1,1]){
            box('#807171',j,side*8-1,5,3);
            box('#caa57c',j,side*8-1,4,1);
          }
        }
        for(let j=-30;j<35;j+=10)box('#71caca',j,j%4,6,1);
        for(let j=-16;j<16;j+=8){
          box(line,j,-10,8,20);
          box(done?'#b86739':paper,j,-9,7,17);
          box(done?'#ffce76':'#998d83',j,-8,6,2);
          box('#784632',j+1,6,6,2);
          box('#6e3a29',j+2,-6,1,12);
          box('#ed9956',j+4,-3,1,8);
          if(!done)box('#244364',j,-5,8,10);
        }
        for(const x of [-18,13]){
          for(const y of [-14,4]){
            box(line,x,y,5,8);box('#ac633a',x+1,y,3,6);box('#ffda89',x+1,y,3,2);
          }
        }
      }
    }else if(i===1&&!done){
      if(!drawTutorialStoneStatic(c,assets.env)){
        box(line,-15,-9,30,16);box(line,-10,-15,20,8);
        box('#877991',-13,-8,26,12);box(paper,-9,-13,16,6);
      }
    }else if(i===2){
      box(line,-3,-26,6,29);
      for(const j of [-1,0,1]){
        box(line,j*8-2,-30,4,12);
        box(line,j*4-5,-19,10,4);
        if(done){
          box('#246359',j*9-9,-36+Math.abs(j)*7,18,15);
          box('#83df90',j*9-7,-38+Math.abs(j)*7,14,9);
          box('#fff097',j*9,-35+Math.abs(j)*7,3,3);
        }
      }
    }else if(i===3){
      for(const j of done?[0,14]:[0]){
        box(line,j-1,-23,3,25);box(line,j-5,-26,11,11);
        box('#ffdd69',j-3,-24,7,7);box('#ffdb7040',j-9,-29,19,18);
      }
    }
    if(!done)box(paper,-2,-42,4,4);
    c.restore();
  }
}

export function paintRelics(c:CanvasRenderingContext2D,x:number,y:number,has:(id:string)=>boolean,h:number,t:number){
  c.save();
  c.translate(Math.round(x),Math.round(y));
  if(has('pet')){
    paintCat(c,-18,6+Math.sin(t*7),t);
    if(has('tail')){
      c.fillStyle='#ffd76d';
      c.fillRect(-29,-5,4,5);
    }
  }
  if(has('cloak')){
    if(h>=18||h<7){
      const glow=c.createRadialGradient(0,-14,4,0,-14,80);
      glow.addColorStop(0,'#e4ff9938');
      glow.addColorStop(1,'#e4ff9900');
      c.fillStyle=glow;c.fillRect(-80,-94,160,160);
    }
    c.fillStyle='#a7ff89';
    c.fillRect(-7,-21,14,2);
    c.fillRect(-9,-19,3,10);
  }
  for(const [i,id] of ['blade','brush','ring','staff'].entries()){
    if(!has(id))continue;
    const angle=t*1.6+i*1.57;
    c.fillStyle=['#c28aff','#6affe1','#ffcf60','#aabaff'][i];
    c.fillRect(Math.round(15*Math.cos(angle)),Math.round(-17+10*Math.sin(angle)),3,3);
  }
  c.restore();
}

export function homeWindow(c:CanvasRenderingContext2D,h:number,t:number,tail:boolean){
  c.save();
  c.fillStyle='#160f21bd';
  c.fillRect(0,0,480,270);
  c.translate(120,20);
  const rect=(color:string,x:number,y:number,w:number,height:number)=>{
    c.fillStyle=color;c.fillRect(x,y,w,height);
  };
  rect('#281a29',-5,-5,250,143);
  for(let i=0;i<10;i++){
    rect(i%2?'#6a3940':'#60343f',i*24,0,23,130);
    rect('#955041',i*24+1,2,2,125);
  }
  rect('#bc7647',51,10,138,89);
  rect('#39283e',55,14,130,81);
  const night=h>=18||h<6;
  rect(night?'#364376':'#83d1e6',58,17,124,75);
  rect(night?'#fff3b0':'#fff9de',84,27,16,16);
  for(let i=0;i<12;i++){
    rect('#7596ae',60+10*i,62-(i%4)*4,10,30+(i%4)*4);
    rect('#263450',60+10*i,76-(i%3)*5,10,16+(i%3)*5);
    rect('#ffcb77',64+10*i,80,3,5);
  }
  rect('#5a3640',118,15,5,80);
  rect('#5a3640',57,50,126,4);
  rect('#e8ac65',38,93,164,5);
  rect('#985138',38,98,164,6);
  rect('#b37143',0,116,240,14);
  rect('#ffda8a',0,116,240,2);
  rect('#f0daae',92,108,55,14);
  rect('#452939',118,108,2,14);
  for(let i=0;i<7;i++)rect(['#77ada2','#c6675e','#ffd187'][i%3],7+i*5,83+i%3*5,4,32-i%3*5);
  c.translate(143,93);
  c.scale(3,3);
  paintCat(c,0,0,t);
  if(tail)rect('#ffe778',-10,-10,3,3);
  c.restore();
}
