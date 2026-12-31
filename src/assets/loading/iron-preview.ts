type Track = readonly [number,number][];
type Clip = {key:string;src:string;frames:number;size:number;hands:Track;off:Track;tips:Track};
export type IronPreview = ReadonlyMap<string, Clip & {sheet:HTMLImageElement}>;

// Only the local workbench can opt into an unpublished bake.
export async function loadIronPreview():Promise<IronPreview|undefined>{
 if(!import.meta.env?.DEV || typeof location==='undefined')return;
 const actor=new URLSearchParams(location.search).get('ironPreview');
 if(!actor || !/^\d+$/.test(actor))return;
 try{
  const base='/tools/art/factory/generated/';
  const response=await fetch(base+'index.json',{cache:'no-store'});
  if(!response.ok)throw Error('manifest');
  const clips:Clip[]=(await response.json()).actors[Number(actor)].clips;
  return new Map(await Promise.all(clips.map(async clip=>{
    if(!/^[a-z]+-[a-f0-9]+\.png$/.test(clip.src)||clip.size!==192||clip.frames!==12||
      ![clip.hands,clip.off,clip.tips].every(track=>track.length===96&&track.every(p=>p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<192))))throw Error('invalid bake');
    const sheet=new Image();
    sheet.src=base+clip.src;
    await sheet.decode();
    if(sheet.naturalWidth!==2304||sheet.naturalHeight!==1536)throw Error('sheet size');
    return [clip.key,{...clip,sheet}] as const;
  })));
 }catch(e){console.warn('铁剑审片资源不可用，沿用原动作',e)}
}
