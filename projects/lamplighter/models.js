// SPDX-License-Identifier: CC0-1.0
// The LanternTown models Lamplighter uses: which generator, which of its variants, which level of detail.
// lod: 1 or 2 picks a modelled/decimated level (buildings and busy props); 0 the full model (small props).
const m = (dir, asset, variant, lod = 1, id = `lt-${asset.replaceAll('_', '-')}`) => ({ id, dir, asset, variant, lod });

export const MODELS = [
  // the square's buildings: the hotel is the dungeon's way in
  m('building', 'hotel', 'grand_four', 1),
  m('building', 'house_timber', 'eaves_inn', 2),
  m('building', 'house_timber', 'tall_shop', 2, 'lt-house-timber-tall'),
  m('building', 'house_stone', 'ochre_front_gable', 2),
  m('building', 'house_stone', 'brick_hip_wide', 2, 'lt-house-stone-brick'),
  m('building', 'shop_corner', 'old_dark_three', 2),
  m('building', 'shop_tailor', 'dusk_worn', 2),
  m('building', 'shop_luggage', 'timber_gable', 2),
  m('building', 'townhouse_narrow', 'neck_blue', 2),
  m('building', 'townhouse_narrow', 'stepped_rose', 2, 'lt-townhouse-rose'),
  m('building', 'gate_arch_town', 'battlement', 1),
  m('building', 'tower_house', 'octagon_slate', 2),
  m('building', 'warehouse', 'long_quay', 2),
  m('building', 'backdrop_row', 'far_ring', 2),
  // plaza
  m('plaza', 'fountain_tiered', 'neglected', 1),
  m('plaza', 'canal_wall', 'ashlar_ladder', 1),
  m('plaza', 'iron_railing', 'rusty_no_kerb', 1),
  // lights: safe ground
  m('lighting', 'lamp_post_gas', 'worn_green', 1),
  m('lighting', 'hanging_lantern', 'hex_brass', 1),
  m('lighting', 'ground_lantern', 'mossy_stone_squat', 1),
  m('lighting', 'table_lantern', 'hurricane_iron_stub', 0),
  m('lighting', 'wall_lantern', 'gallows_forged', 1),
  m('lighting', 'brazier', 'dying_embers', 1),
  m('lighting', 'paper_lantern', 'tall_red_old', 0),
  // street dressing, cover and loot spots
  m('street', 'barrel', 'old_keg', 0),
  m('street', 'crate_stack', 'dock_six', 1),
  m('street', 'market_stall', 'curio_blue', 1),
  m('street', 'market_stall', 'old_plain_small', 1, 'lt-market-stall-small'),
  m('street', 'cafe_table', 'bistro_cloth', 0),
  m('street', 'cafe_chair', 'bentwood_black', 0),
  m('street', 'bench_park', 'plain_weathered', 1),
  m('street', 'well_stone', 'open_mossy', 1),
  m('street', 'hand_cart', 'coster_open', 1),
  m('street', 'wheelbarrow', 'old_weathered', 1),
  m('street', 'sack_pile', 'big_heap', 1),
  m('street', 'rowboat', 'tarred_long', 1),
  m('street', 'mooring_post', 'bollard', 0),
  m('street', 'luggage_stack', 'worn_pair', 0),
  m('street', 'luggage_stack', 'oxblood_tower', 0, 'lt-luggage-tower'),
  m('street', 'milk_churns', 'battered_mixed', 0),
  m('street', 'pigeons', 'roosting_pair', 1),
  m('street', 'notice_board', 'tattered_wide', 1),
  m('street', 'post_box', 'old_rusty', 0),
  m('street', 'flower_pots', 'mossy_old', 1),
  m('street', 'newspaper_kiosk', 'small_worn', 1),
  m('street', 'bucket_set', 'sweeper', 0),
  m('street', 'signpost_finger', 'red_lantern', 0),
  // greenery and decor
  m('veg', 'tree_plane', 'leaning_thin', 2),
  m('veg', 'tree_cypress', 'old_ragged', 2),
  m('veg', 'topiary', 'shaggy_ball', 1),
  m('decor', 'hanging_sign', 'locksmith_cutout', 0),
  m('decor', 'statue_figure', 'scholar_hooded', 1),
];
