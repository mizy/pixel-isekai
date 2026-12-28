import type { FieldBoss } from '../../data';

// The caller's current path is exactly the authoritative danger disc/annulus.
// This is a material cue, not another range indicator or a combat state.
export function fieldWarningTexture(ctx:CanvasRenderingContext2D,id:FieldBoss,
  x:number,y:number,inner:number,outer:number,progress:number) {
  ctx.save();
  ctx.clip('evenodd');
  ctx.globalAlpha *= 0.48 + 0.32 * Math.max(0,Math.min(1,progress));
  ctx.beginPath();
  if (id === 'moon_water_demon') {
    ctx.strokeStyle='#93eeff';
    ctx.lineWidth=1.5;
    for (const row of [-6,0,6]) {
      ctx.moveTo(x-9,y+row);
      for (let i=1;i<=6;i++) ctx.lineTo(x-9+i*3,y+row+Math.sin(i*Math.PI/2)*2);
    }
    ctx.stroke();
  } else if (id === 'slime_king') {
    // Sparse, stepped gel droplets, with no continuous secondary boundary.
    ctx.fillStyle='#ffce8e';
    for (let i=0;i<7;i++) {
      const a=i*2*Math.PI/7+0.36;
      const radius=outer*(i%2===0?0.66:0.54);
      const px=Math.round(x+Math.cos(a)*radius);
      const py=Math.round(y+Math.sin(a)*radius);
      ctx.rect(px-1,py-3,2,2);
      ctx.rect(px-2,py-1,4,3);
      ctx.rect(px-1,py+2,2,1);
    }
    ctx.fill();
  } else {
    // Angular breaks in stone, entirely inside the red material. On a ring
    // leave both the safe hole and its boundary unmarked by this texture.
    ctx.strokeStyle='#e7c6a2';
    ctx.lineWidth=1.5;
    ctx.lineCap='butt';
    ctx.lineJoin='miter';
    const radius=inner ? (inner+outer)/2 : outer*0.64;
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4+0.19;
      const rx=Math.cos(a),ry=Math.sin(a),tx=-ry,ty=rx;
      const px=x+rx*radius,py=y+ry*radius;
      ctx.moveTo(Math.round(px-tx*5-rx*3),Math.round(py-ty*5-ry*3));
      ctx.lineTo(Math.round(px-tx*1+rx*1),Math.round(py-ty*1+ry*1));
      ctx.lineTo(Math.round(px+tx*2-rx*1),Math.round(py+ty*2-ry*1));
      ctx.lineTo(Math.round(px+tx*5+rx*4),Math.round(py+ty*5+ry*4));
    }
    ctx.stroke();
  }
  ctx.restore();
}
