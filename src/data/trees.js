// Which perks matter first, and what NEU's tree files leave out. Names, positions, values and most costs come from NEU
// (constants/hotmlayout.json, hotflayout.json).

/** Whisper cost exponent: cost of level n = (n + 1) ^ x. Fandom "Heart of the Forest/List", edited Mar 31 2026. */
export const HOTF_COST = { sweep: 3, strength_boost: 3.1, foraging_fortune: 3.105, speed_boost: 3.1, luck_of_the_forest: 3.07, daily_wishes: 3.1,
  '250_gifts': 3, deep_waters: 2.9, efficient_forager: 2.6, collector: 2.9, forest_strength: 3.4, hunters_luck: 3.2, galateas_might: 3.2,
  essence_fortune: 3, forest_speed: 3.4, half_empty: 4.1, half_full: 4.1, ricochet: 5.5 };

/** Importance 1 to 3 for the "best next" order. Everything else is 0.5. */
export const WEIGHT = {
  mining_fortune: 3, mining_speed: 3, fortunate_mineman: 3, speedy_mineman: 3, powder_buff: 2.5, efficient_miner: 2, professional: 2, gem_lover: 2,
  strong_arm: 1.5, metal_head: 1.5, old_school: 1.5, mining_master: 2, rags_to_riches: 1.5, eager_adventurer: 1.5, seasoned_mineman: 1.5, core_of_the_mountain: 2.5,
  great_explorer: 1, titanium_insanium: 1, mole: 1, quick_forge: 1, no_stone_unturned: 1, surveyor: 1,
  sweep: 3, foraging_fortune: 3, luck_of_the_forest: 2, center_of_the_forest: 2.5, daily_wishes: 1.5, '250_gifts': 1.5, efficient_forager: 1.5, timber: 2, two_for_one: 1.5,
  forest_strength: 1, forest_speed: 1, foraging_madness: 3, early_bird: 2.5, precision_cutting: 1.5, tree_whisperer: 1.5, hunters_luck: 1,
  peak_of_the_mountain: 2.5, mining_speed_boost: 2, pickobulus: 1.5, axe_toss: 1.5,
};

/** Perks that raise a tracked stat everywhere: key → [stat, NEU field]. A number instead of a field is a fixed value. */
export const PERK_STATS = {
  mining_speed: [['MS', 'stat']], speedy_mineman: [['MS', 'stat']], mining_fortune: [['MF', 'stat']], fortunate_mineman: [['MF', 'stat']],
  efficient_miner: [['SP', 'stat']], seasoned_mineman: [['MW', 'stat']],
  sweep: [['SW', 'stat']], foraging_fortune: [['FO', 'stat']], foraging_madness: [['SW', 10], ['FO', 50]], efficient_forager: [['OW', 'stat']], hunters_luck: [['HF', 'stat']],
};

/** Mining Fortune, Farming Fortune and Foraging Fortune per skill level (Fandom skill pages). */
export const SKILL_STATS = { FARMING: ['FF', 4], MINING: ['MF', 4], FORAGING: ['FO', 4] };

export const TIER_SBXP = [35, 45, 60, 75, 90, 110, 130, 180, 210, 240];
export const HOW = {
  hotm: 'Commissions machen. Die ersten vier am Tag geben extra HotM-XP.',
  hotf: 'Tree Gifts auf Galatea holen und bei Starlyn Contests mitmachen.',
};
