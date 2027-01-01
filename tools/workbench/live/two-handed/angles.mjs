import {profiles} from '../../../../art-source/animation/combat/two-handed/profiles.mjs';

// Cross sections in percent of length, tip to pommel. Orthographic roll about the grip.
export function paintAngle(ctx,asset,roll){
  const profile=profiles[asset.id],p=asset.palette;
  const c=Math.cos(roll),s=Math.sin(roll);
  const scale=asset.totalLength/200;
  const pivot=200*(1-asset.gripRatio);
  ctx.save();
  ctx.scale(scale,scale);
  ctx.translate(0,-pivot);
  for(const [part,rows] of Object.entries(profile)){
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      for(let y=a[0]*2;y<b[0]*2;y++){
        const t=(y*.5-a[0])/(b[0]-a[0]);
        const [,l,r,h]=a.map((v,j)=>2*(v+(b[j]-v)*t));
        const mid=(l+r)/2,half=(r-l)/2;
        const blade=part==='blade',leather=part==='handle';
        const radius=Math.max(.65,Math.hypot(half*c,h*s));
        const left=Math.floor(mid*c-radius),right=Math.ceil(mid*c+radius);
        const seam=profile.handle[0][0]*2;
        const gy=v=>Math.round(v<=seam?v*(pivot-7)/seam:pivot-7+(v-seam)*(207-pivot)/(200-seam));
        const row=gy(y),height=gy(y+1)-row;
        ctx.fillStyle='#141c2b';ctx.fillRect(left-1,row,right-left+2,height);
        for(let x=left;x<right;x++){
          const u=(x+.5-mid*c)/radius;
          const v=u*c+s*Math.sqrt(Math.max(0,1-u*u));
          let ink;
          if(blade){
            const bevel=asset.kind==='dao'?v:Math.abs(v);
            ink=bevel>.72?p.steelLight:u>.22?p.steelDark:p.steel;
            if(Math.abs(v)<.16&&p.fuller)ink=p.fuller;
            if(u<-.7)ink=p.steelLight;
            if(Math.abs(c)<.1)ink=u<-.35?p.steelLight:u<.1?p.steel:p.steelDark;
          }else if(leather){
            ink=(y+Math.round(2*v))%6<2||u>.45?p.leatherDark:p.leather;
            if(y<151||y>188)ink=u<0?p.brassLight:p.brass;
          }else{
            ink=u<-.5||y===143||y===195?p.brassLight:u>.65?p.leatherDark:p.brass;
            if(Math.abs(v)<.29&&y>140&&y<146)ink=p.gem;
          }
          ctx.fillStyle=ink;ctx.fillRect(x,row,1,height);
        }
      }
    }
  }
  ctx.restore();
}

export function anglePainter(asset){
  const sprites=new Map();
  return (ctx,rig,roll)=>{
    if(!sprites.has(roll)){
      const canvas=document.createElement('canvas');
      canvas.width=48;
      canvas.height=200;
      const g=canvas.getContext('2d');
      g.translate(24,200*(1-asset.gripRatio));
      g.scale(200/asset.totalLength,200/asset.totalLength);
      paintAngle(g,asset,roll);
      sprites.set(roll,canvas);
    }
    const {x,y,angle}=rig.weapon;
    const k=rig.asset.totalLength/200;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.scale(k,k);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sprites.get(roll),-24,-200*(1-asset.gripRatio));
    ctx.restore();
  };
}
