import faces from '../atlases/dialogue-faces.json';
import book from '../atlases/chapter-one.json';
import type { createImageBatch } from './images';

type Batch=Pick<ReturnType<typeof createImageBatch>,'signal'|'loadOptional'>;
type Clip={duration:number;frames:number[][][]};
export type StoryJoints=Readonly<Record<number,readonly [string,number,number]>>;
type Project={actor?:string;joints?:Record<string,StoryJoints>;cuts:number[][];poses:Record<string,Record<string,Clip>>};
type Entry={key:string;actions:string[];texture?:string};
type Gear={slot?:string;rect?:number[];density?:number;tipLength?:number};
const projects:Record<string,Entry[]>=book.projects;
const gear:Record<string,Gear>=book.gear;
const portraits:Record<string,string>=book.portraits;
const cells:Record<string,number>=book.icons;
export function chapterGear(id:string) {
  return Object.hasOwn(book.gear,id) ? structuredClone(book.gear[id as keyof typeof book.gear]) : undefined;
}
export function chapterPortrait(id:string) {
  return Object.hasOwn(portraits,id) ? portraits[id] : undefined;
}
function region(source:HTMLImageElement,[x,y,width,height,pivotX,pivotY]:number[]){
  return {source,x,y,width,height,pivotX,pivotY};
}

// Resource lifetime follows the owning scene's batch. A pending or missing pack uses the original art.
export function chapterArt(base:string,batch:Batch){
  const root=base+'chapter-one/';
  const textures=new Map<string,HTMLImageElement|null>();
  const tracks=new Map<string,Project|null>();
  function texture(file:string){
    if(!textures.has(file)&&!batch.signal.aborted){
      textures.set(file,null);
      void batch.loadOptional(root+file).then(img=>{if(!batch.signal.aborted)textures.set(file,img)});
    }
    return textures.get(file);
  }
  function motion(id:string,view:string,action:string,seconds:number,progress?:number){
    const entry=projects[id]?.find(e=>e.actions.includes(action));
    if(!entry)return;
    const key=entry.key;
    if(!tracks.has(key)&&!batch.signal.aborted){
      tracks.set(key,null);
      void fetch(root+key+'.json',{signal:batch.signal}).then(r=>r.ok?r.json():null)
        .then(data=>{if(!batch.signal.aborted)tracks.set(key,data)}).catch(()=>{});
    }
    const project=tracks.get(key),image=texture(entry.texture??key+'.png');
    const clip=project?.poses[view]?.[action];
    if(!image||!clip||!project)return;
    const index=progress===undefined?Math.floor(((seconds*1000)%clip.duration+clip.duration)%clip.duration/40):
      Math.floor(Math.max(0,Math.min(.99999,progress))*clip.frames.length);
    if(entry.texture && (id!==project.actor || !project.joints?.[view]))return;
    return {image,cuts:project.cuts,frame:clip.frames[index],actor:project.actor,view,joints:project.joints?.[view]};
  }
  function held(id:string){
    const data=gear[id];
    if(!data?.rect)return;
    const image=texture(id+'.png');
    if(!image)return;
    const {source,...cut}=region(image,data.rect);
    return {source,density:data.density,part:{...cut,tipLength:data.tipLength,u:0,v:0}};
  }
  function portrait(id:string){
    if(id.endsWith('-dialogue')&&Object.hasOwn(faces,id.slice(0,-9)))return texture('../actors/expressions/'+id+'.webp');
    const file=chapterPortrait(id);
    return file?texture(file):undefined;
  }
  function icon(id:string){
    const cell=cells[id];
    if(typeof cell!=='number')return;
    const image=texture('icons.png');
    if(image)return {image,x:cell%8*16,y:Math.floor(cell/8)*16};
  }
  return Object.freeze({motion,held,portrait,icon});
}
export type ChapterArt=ReturnType<typeof chapterArt>;
