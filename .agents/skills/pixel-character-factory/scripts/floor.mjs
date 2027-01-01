import {plant,sample} from 'mz-animate';
import assert from 'node:assert/strict';

// Measure the sole after rotation, including both heel and toe.
export function ground(input,images,runClearance){
  const {rig,clips}=input;
  const legs=images.nearFront?['nearFront','farFront','nearHind','farHind']:['near','far'];
  const soles=legs.flatMap(side=>{
    const id=images[side+'Boot']?side+'Boot':side;
    const im=images[id],{width:w,height:h}=im;
    const pixels=im.getContext('2d').getImageData(0,0,w,h).data;
    const points=[];
    for(let x=0;x<w;x+=2)for(let y=h-1;y>=0;y--){
      if(pixels[(y*w+x)*4+3]>145){points.push([id,[x,y+1]]);break}
    }
    assert(points.length>10,id);
    return points;
  });
  const gap=pose=>Math.min(...soles.map(([id,pt])=>plant(pose,id,pt,[576,1320])[1]));
  const preview={...input,bones:rig.bones,order:Object.keys(rig.bones),chains:[],timebase:1000,
    width:1152,height:1408,parts:input.parts.map(p=>({...p,bone:p.id,mesh:rig.meshes[p.id],
      width:images[p.id].width,height:images[p.id].height}))};
  if(runClearance){
    const clip=clips.run;
    const track=clip.tracks["hip.y"];
    assert.equal(track.length,2*runClearance.length+1);
    // Correct the foot projection under the hem, keeping the pelvis on its smooth arc.
    const delta=track.map(([t],i)=>gap(sample(preview,"run",t%clip.duration))-runClearance[i%runClearance.length]);
    for(const id of legs){
      const old=clip.tracks[id+".y"];
      clip.tracks[id+".y"]=track.map(([t],i)=>[t,(old?.[i][1]??0)+delta[i]]);
    }
  }
  const anchored=['walk','idle','greet','bow','guard'];
  for(const [key,clip] of Object.entries(clips)){
    const track=clip.tracks['hip.y'];
    if(!track||!anchored.includes(key))continue;
    const corrected=track.map(([t,v])=>[t,v+gap(sample(preview,key,Math.min(t,clip.duration-1)))]);
    clip.tracks['hip.y']=corrected;
  }
  let error=0;
  return {check(key,pose,tick){
    if(runClearance&&key==="run"){
      const clearance=runClearance[(tick/40)%runClearance.length];
      assert(Math.abs(gap(pose)-clearance)<1,"跑步触地或腾空高度异常 "+tick);
    }
    if(!anchored.includes(key))return;
    error=Math.max(error,Math.abs(gap(pose)));
    assert(error<1,key+' support error '+error);
  },get error(){return error}};
}
