import {assembleStory,type StoryFrame} from '../skeletal/story';
import type { ActorSheets } from '../../assets';

export function paintChapter(ctx:CanvasRenderingContext2D,sheets:ActorSheets|null,id:string,
  view:string,action:string,time:number,x:number,y:number,scale=1,progress?:number){
  const take=sheets?.chapter?.motion(id,view,action,time,progress);
  return paintChapterFrame(ctx,assembleStory(sheets??undefined,take),x,y,scale);
}

export function paintChapterFrame(ctx:CanvasRenderingContext2D,take:StoryFrame|undefined,
  x:number,y:number,scale=1){
  if(!take?.frame)return false;
  ctx.save();
  ctx.translate(x,y);ctx.scale(scale,scale);
  for(const [part,a,b,c,d,u,v,alpha] of take.frame){
    const [sx,sy,w,h]=take.cuts[part];
    ctx.save();ctx.globalAlpha*=alpha;
    ctx.transform(a,b,c,d,u,v);
    ctx.drawImage(take.sources?.[part]??take.image,sx,sy,w,h,0,0,w,h);
    ctx.restore();
  }
  ctx.restore();
  return true;
}
