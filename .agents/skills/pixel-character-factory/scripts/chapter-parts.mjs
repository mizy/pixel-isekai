import {createCanvas} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';

// The transforms keep the author's pivots. Only props need pixels in this atlas.
const body=/^(head(Turn[12])?|scarf|coat|torso|(near|far)(Upper|Glove|Thigh|Boot|Shin|Foot)|(left|right)Leg)$/;
export function residentProjects(out){
  const images=new Map(),projects=[];
  return {
    add(key,parts,textures,poses,names,pivots){
      const hashes=[...textures.keys()];
      for(const ids of Object.values(names))for(const [name,i] of Object.entries(ids)){
        if(!body.test(name))images.set(hashes[i],parts[i]);
      }
      projects.push({key,hashes,poses,names,pivots});
    },
    publish(){
      if(!projects.length)return;
      const width=1024,uv=new Map();
      let x=1,y=1,h=0;
      for(const [hash,i] of [...images].sort((a,b)=>b[1].height-a[1].height)){
        if(x+i.width>=width){x=1;y+=h+2;h=0}
        if(i.width+2>width||y+i.height>=4096)throw Error('道具图集越界');
        uv.set(hash,[x,y,i.width,i.height]);
        h=Math.max(h,i.height);x+=i.width+2;
      }
      const canvas=createCanvas(width,y+h+1),ctx=canvas.getContext('2d');
      for(const [hash,i] of images)ctx.drawImage(i,...uv.get(hash).slice(0,2));
      const texture='story-props.png';
      writeFileSync(out+texture,canvas.toBuffer('image/png'));
      for(const {key,hashes,poses,names,pivots} of projects){
        const cuts=hashes.map(hash=>uv.get(hash)??[]);
        const joints={};
        for(const [dir,ids] of Object.entries(names)){
          const bones=joints[dir]={};
          for(const [name,i] of Object.entries(ids)){
            if(!body.test(name))continue;
            if(bones[i])throw Error(key+' overlapping joints '+dir+'/'+name);
            bones[i]=[name,...pivots[dir][name]];
          }
        }
        writeFileSync(out+key+'.json',JSON.stringify({texture,actor:key.split('-').at(-1),cuts,poses,joints})+'\n');
      }
    }
  };
}
