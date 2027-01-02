import {clothes} from './chapter-one';
import { REFORGE_COST, isReforgeAction, type ReforgeAction } from './reforge';
import { WEAPON_BY_ID, type WeaponId, forgeQuality, readTraits, type ForgeTraits } from './weapons';

import { retained } from './retained';
export const KIT_SIZE = 6;
type Tailored=Exclude<typeof clothes[number]['id'],'silver-coat'|'silver-trousers'|'ember-coat'|'ember-trousers'>;
const tailored=Object.fromEntries(clothes.filter(c=>! /^(silver|ember)-/.test(c.id)).map(c=>[c.id,Object.freeze({...c,tone:'silver' as const})])) as Record<Tailored,{id:Tailored;slot:'coat'|'trousers';tone:'silver';name:string}>;
export type ClothingPattern=Tailored;
export const clothingPatterns=Object.freeze(tailored);
export function isClothingPattern(id:string):id is ClothingPattern{return Object.hasOwn(clothingPatterns,id)}
export const BASE_KIT_STYLES = Object.freeze(['银鬃甲','银鬃戒','星火甲','星火戒'] as const);
export const KIT_STYLES = Object.freeze([...BASE_KIT_STYLES,...Object.keys(retained) as (keyof typeof retained)[],...Object.keys(tailored) as Tailored[]] as const);
export type KitStyle = typeof KIT_STYLES[number];
export type KitItem = Readonly<{slot:number; style:KitStyle; traits:ForgeTraits; rank:number; locked?:true}>;
export type Kit = Readonly<{items:readonly KitItem[]; marks:number; armor?:number; ring?:number}>;
export const EMPTY_KIT: Kit = Object.freeze({items:Object.freeze([]),marks:0});
export const KIT_COST = Object.freeze({upgrade:6, salvage:1, markLimit:999});
// Stable IDs for independent clothes. The old kit style and save slots stay readable.
export const garments = Object.freeze({
  ...retained,...tailored,
  银鬃甲: Object.freeze({ id:'silver-coat', slot:'coat', tone:'silver', name:'银鬃衣' }),
  银鬃戒: Object.freeze({ id:'silver-trousers', slot:'trousers', tone:'silver', name:'银鬃裤' }),
  星火甲: Object.freeze({ id:'ember-coat', slot:'coat', tone:'ember', name:'星火衣' }),
  星火戒: Object.freeze({ id:'ember-trousers', slot:'trousers', tone:'ember', name:'星火裤' }),
} as const satisfies Record<KitStyle, { id:string; slot:'coat'|'trousers'; tone:GarmentTone; name:string }>);
export const armorStyle = (style:KitStyle) => garments[style]?.slot === 'coat';
export function clothingName(style:KitStyle){ return garments[style].name; }

export function readKit(raw:unknown):Kit|undefined {
  if(!raw||typeof raw!=='object')return;
  const value=raw as Kit;
  const marks=Number.isInteger(value.marks)&&value.marks>=0&&value.marks<=KIT_COST.markLimit?value.marks:0;
  const items:KitItem[]=[];
  if(Array.isArray(value.items))for(const entry of value.items.slice(0,KIT_SIZE)){
    if(!entry||!KIT_STYLES.includes(entry.style))continue;
    const {slot,style,rank}=entry;
    const traits=readTraits(entry.traits);
    if(!traits||!Number.isInteger(slot)||slot<1||slot>KIT_SIZE||items.some(i=>i.slot===slot))continue;
    items.push(Object.freeze({slot,style,traits,rank:[0,1,2].includes(rank)?rank:0,
      ...(entry.locked===true?{locked:true as const}:{})}));
  }
  if(!items.length&&!marks)return;
  const armor=items.find(i=>i.slot===value.armor&&armorStyle(i.style));
  const ring=items.find(i=>i.slot===value.ring&&!armorStyle(i.style));
  return Object.freeze({items:Object.freeze(items),marks,...(armor?{armor:armor.slot}:{}),...(ring?{ring:ring.slot}:{})});
}

export function kitPiece(item:KitItem){
  const armor=armorStyle(item.style);
  const {attack,haste,critical}=item.traits;
  return {attack:attack+(armor?0:1+item.rank), guard:armor?1+item.rank:0,
    spell:haste===10?3:haste/4, mana:critical/3};
}

export type GarmentTone = 'silver' | 'ember';
export type ClothingLook = Readonly<{ coat?: GarmentTone; trousers?: GarmentTone }>;
export function clothingCuts(kit?:Kit){
  const find=(slot?:number)=>kit?.items.find(i=>i.slot===slot);
  const coat=find(kit?.armor),trousers=find(kit?.ring);
  return [coat&&garments[coat.style].id,trousers&&garments[trousers.style].id] as const;
}
export function clothingLook(kit?: Kit): ClothingLook | undefined {
  if (!kit?.armor && !kit?.ring) return;
  function tone(item?: KitItem) {
    if (item) return garments[item.style].tone;
  }
  return {
    coat: tone(kit.items.find(i => i.slot === kit.armor && armorStyle(i.style))),
    trousers: tone(kit.items.find(i => i.slot === kit.ring && !armorStyle(i.style))),
  };
}

// Clothing bonuses are derived from the two worn instances. An empty slot always contributes zero.
function grade(kit:Kit,slot:number|undefined) {
  if (!slot) return 0;
  const item=kit.items.find(piece=>piece.slot===slot);
  return item ? 1+item.rank : 0;
}

export function clothingBenefits(kit:Kit=EMPTY_KIT) {
  const vitality=grade(kit,kit.armor),luck=grade(kit,kit.ring);
  return {vitality,hp:vitality*4,luck,movement:luck/100};
}

// Mana uses integer tenths until the final projection. Never persist derived totals.
export function kitBonus(kit:Kit=EMPTY_KIT){
  let attack=0,guard=0,spell=0,mana=0,silver=0,ember=0;
  for(const item of kit.items){
    if(item.slot!==kit.armor&&item.slot!==kit.ring)continue;
    const v=kitPiece(item);
    attack+=v.attack; guard+=v.guard; spell+=v.spell; mana+=v.mana;
    if(Object.hasOwn(tailored,item.style))continue;
    if(garments[item.style].tone==='silver')silver++;else if(garments[item.style].tone==='ember')ember++;
  }
  if(silver===2)attack+=2;
  if(ember===2)spell+=3;
  return {attack,guard,spell,mana:mana/10,silver,ember,...clothingBenefits(kit)};
}

// Display the contributions already resolved in weapon stats and kitBonus. Never feed them back into damage.
export function equipmentAttributes(kit:Kit|undefined, weapon?:Readonly<{id?:WeaponId;atkBonus:number;speed:number}>|null){
  const {attack,spell,vitality,luck}=kitBonus(kit);
  const haste=weapon?.id ? Math.round((weapon.speed-WEAPON_BY_ID[weapon.id].speed)*100) : 0;
  return Object.freeze({strength:(weapon?.atkBonus??0)+attack,agility:haste,intellect:spell,vitality,luck});
}

export function kitSwap(kit:Kit,item:KitItem){
  const key=armorStyle(item.style)?'armor':'ring';
  return {...kit,[key]:kit[key]===item.slot?undefined:item.slot};
}

// One boss mark improves one unfinished stat. At full epic values the final step unlocks legendary.
export function polish(t:ForgeTraits,sample:number):ForgeTraits {
  if(!(sample>=0&&sample<1))throw new RangeError('Invalid polish sample');
  const options:ForgeTraits[]=[];
  if(t.attack<2)options.push({...t,attack:t.attack+1});
  if(t.haste<8)options.push({...t,haste:t.haste+4});
  if(t.critical<6)options.push({...t,critical:t.critical+3});
  if(forgeQuality(t)==='传奇')return t;
  return Object.freeze(options[Math.floor(sample*options.length)]??{...t,haste:10});
}

export type KitAction =  ReforgeAction|'reforge'|'saveA'|'saveB'|'useA'|'useB'|'temper'|import('./hunt').HuntTune|'wear'|'lock'|'salvage'|'upgrade'|'polish'|'weapon';
export function kitCost(action:KitAction|ClothingPattern){
  if(isClothingPattern(action))return {coin:0,gel:1};
  if(isReforgeAction(action))return REFORGE_COST;
  return {coin:action==='upgrade'||action==='temper'?KIT_COST.upgrade:0,
    gel:action==='upgrade'||action==='temper'?1:action==='salvage'?-KIT_COST.salvage:0};
}
