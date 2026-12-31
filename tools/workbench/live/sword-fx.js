// All samples come from the selected skin, weapon and facing. No particles survive a seek.
function spark(c,x,y,r,color,angle) {
  c.save();c.translate(x,y);c.rotate(angle);
  c.beginPath();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4, length=i%2 ? r*.14 : i%4 ? r*.6 : r;
    c.lineTo(Math.cos(a)*length,Math.sin(a)*length);
  }
  c.closePath();c.fillStyle=color;c.fill();c.restore();
}
function line(c,from,to,color,width) {
  c.beginPath();c.moveTo(from.x,from.y);c.lineTo(to.x,to.y);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function edge(c,points,color,width) {
  c.beginPath();
  if(points.length<2)return;
  c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length-1;i++){
    const p=points[i],q=points[i+1];
    c.quadraticCurveTo(p.x,p.y,(p.x+q.x)/2,(p.y+q.y)/2);
  }
  c.lineTo(points.at(-1).x,points.at(-1).y);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function swordLight(c,clip,phase,live,history,size,front) {
  if(!live.tip || phase<-.77 || phase>.86)return;
  const heavy=clip.effect==='fall', stab=clip.effect==='thrust';
  const color=clip.color;
  const power=Math.min(1,(phase+.77)*2.2,Math.max(0,(.79-phase)*2.1));
  const tip=live.tip, hand=live.nearHand;
  c.save();c.globalCompositeOperation='lighter';c.lineJoin='round';c.lineCap='round';
  if(!front){
    const positions=history.filter(k=>k.phase<phase && k.phase>phase-(heavy?1.05:.82));
    if(phase<=clip.trait.trailEnd)positions.push({tip,hand});
    if(clip.trait.charge && phase<-.22){
      const bloom=Math.sin(Math.PI*(phase+.77)/.55);
      c.globalAlpha=bloom*.85;
      for(let i=0;i<9;i++){
        const a=i*2.4+phase,r=(.22-phase)*size*(11+i*2);
        spark(c,tip.x+r*Math.cos(a),tip.y+r*Math.sin(a),size*(2+i%4),color,a);
      }
    }
    const rim=positions.map(s=>s.tip);
    const inner=positions.map(({tip,hand},i)=>{
      const t=i/positions.length;
      const width=(heavy ? .67 : .48)*Math.sin(Math.PI*t*.78)*power;
      return {x:tip.x+(hand.x-tip.x)*width,y:tip.y+(hand.y-tip.y)*width};
    });
    if(rim.length>1){
      c.globalAlpha=.29*power;
      c.beginPath();
      for(const p of [...rim,...inner.slice().reverse()])c.lineTo(p.x,p.y);
      c.closePath();c.fillStyle=color;c.fill();
      c.globalAlpha=.34*power;
      edge(c,rim,color,size*(heavy?9:6));
      c.globalAlpha=.9*power;
      edge(c,rim,color,size*2.8);
      edge(c,rim.slice(Math.floor(rim.length*.25)),'#fffbea',size*1.15);
      c.globalAlpha=.48*power;edge(c,inner,color,size);
      if(!stab && rim.length>5){
        const filament=positions.slice(1,-1).map(({tip,hand},i)=>{
          const k=1+.11*Math.sin(Math.PI*i/(positions.length-2));
          return {x:hand.x+(tip.x-hand.x)*k,y:hand.y+(tip.y-hand.y)*k};
        });
        edge(c,filament,color,size*.9);
        for(let i=3;i<filament.length;i+=7){
          const pt=filament[i];spark(c,pt.x,pt.y,(i%4+2)*size,'#fff7dd',i);
        }
      }
    }
    if(clip.trait.echo && positions.length>1){
      const ghost=history.find(s=>s.phase>phase-.3);
      if(ghost && phase<.39){
        c.globalAlpha=.21*power;
        line(c,ghost.hand,ghost.tip,color,4*size);
      }
    }
  }else{
    c.globalAlpha=.5*power;
    line(c,hand,tip,color,3*size);
    const weight=Math.max(0,1-Math.abs(phase)*2.2);
    c.globalAlpha=power;
    spark(c,tip.x,tip.y,(3+weight*6)*size,'#fffbea',phase*.8);
    const hit=history.find(s=>s.phase===0);
    if(phase>=0&&hit){
      const dx=hit.tip.x-hit.hand.x,dy=hit.tip.y-hit.hand.y;
      const heading=Math.atan2(dy,dx);
      const t=Math.min(1,phase/.8);
      if(stab){
        c.globalAlpha=.82*(1-t);
        for(const off of [-1,0,1]){
          const x=hit.tip.x-Math.sin(heading)*off*6*size,y=hit.tip.y+Math.cos(heading)*off*6*size;
          line(c,{x:x-dx*.66,y:y-dy*.66},{x:x+dx*(.12+t*.38),y:y+dy*(.12+t*.38)},off?color:'#ffffff',size*(off?1.2:2));
        }
      }
      for(let i=0;i<(heavy?17:8);i++){
        const a=heading+Math.sin(i*4.2)*(stab ? .5 : 2.45);
        const travel=(6+Math.sqrt(t)*(15+(i*13)%23)) * size;
        const x=hit.tip.x+travel*Math.cos(a),y=hit.tip.y+travel*Math.sin(a)+t*t*10*size;
        c.globalAlpha=(1-t)*.89;
        spark(c,x,y,(1-t)*(2+i%4)*size,i%3?color:'#fffbe6',a);
      }
    }
  }
  c.restore();
}
