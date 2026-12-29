import { FIELD_BOSSES } from '../../data';

declare const __FIELD_BOSS_SHEETS__: readonly string[];
type Boss = keyof typeof FIELD_BOSSES;
export type BossSheets = Partial<Record<Boss, HTMLImageElement>>;

// Only registered bosses can request a texture. A staged PNG alone never opts in.
export async function loadBossSheets(base:string, optional:(url:string)=>Promise<HTMLImageElement|null>):Promise<BossSheets>{
  const shipped = typeof __FIELD_BOSS_SHEETS__ === 'undefined' ? [] : __FIELD_BOSS_SHEETS__;
  const keys = (Object.keys(FIELD_BOSSES) as Boss[]).filter(id=>shipped.includes(id));
  const sheets = await Promise.all(keys.map(id=>optional(base+'monsters/'+id+'.png')));
  const result:BossSheets={};
  for(const [i,id] of keys.entries()){
    const image=sheets[i];
    if(image)result[id]=image;
  }
  return result;
}
