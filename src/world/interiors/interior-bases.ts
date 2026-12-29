import type { InteriorId } from '../../data';
// Feet occupy the base of each sprite. Upper edges are deliberately walk-behind.
const tavernBases: Readonly<Record<string, readonly [number,number]>> = Object.freeze({
  tavern_firewood_basket:[25,14], tavern_soup_cauldron:[31,22],
  tavern_prep_table:[48,19], tavern_barrel_rack:[40,21],
  round_table:[39,22], chair_front:[17,13], bar_counter:[96,23],
  tavern_ingredient_sacks:[23,15], tavern_traveler_pack:[21,12], flower_planter:[19,12],
});

const guildBases:Readonly<Record<string, readonly [number,number]>>=Object.freeze({
 guild_map_basket:[22,13],guild_floor_lantern:[11,8],bench:[43,14],
 round_table:[39,22],chair_front:[17,13],guild_reception_counter:[104,25],
 guild_scroll_archive:[40,16],guild_strategy_table:[62,27],guild_training_display:[34,16],
 guild_dispatch_chest:[27,17],
});
const smithyBases:Readonly<Record<string,readonly [number,number]>>=Object.freeze({
 smithy_hearth_forge:[55,22],smithy_closed_bellows:[32,16],smithy_charcoal_bin:[30,18],smithy_water_barrel:[28,21],smithy_anvil_stump:[32,18],smithy_workbench:[64,22],smithy_copper_lantern:[12,10],smithy_ore_crate:[30,18],
});
const towerBases:Readonly<Record<string,readonly [number,number]>>=Object.freeze({
 tower_spellbook_shelf:[43,15],tower_teaching_lectern:[30,18],tower_armillary:[30,17],tower_crystal_pedestal:[23,16],tower_study_table:[61,20],tower_scroll_crate:[23,16],tower_gem_lantern:[12,9],
});

export const INTERIOR_BASES=Object.freeze({'moon-deer-tavern':tavernBases,'morningstar-guild':guildBases,'morningstar-smithy':smithyBases,'star-tower':towerBases});
export const interiorBase=(id:InteriorId,prop:string)=>INTERIOR_BASES[id][prop];
