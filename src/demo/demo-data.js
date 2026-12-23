// Demo player so the app can be tried without an API key (type "demo" as the player name).
import { inventoryBlob, item } from '../lib/nbt-writer.js';

export const DEMO_UUID = '0123456789abcdef0123456789abcdef';
const gear = (id, reforge, enchants = {}, extra = {}) => item(id, { extra: { ...(reforge && { modifier: ['string', reforge] }),
  ...(Object.keys(enchants).length && { enchantments: ['compound', Object.fromEntries(Object.entries(enchants).map(([k, v]) => [k, ['int', v]]))] }), ...extra } });
const acc = (id, name, rarity) => item(id, { name, lore: ['', `${rarity} ACCESSORY`] });

export function demoProfiles() {
  return {
    success: true,
    profiles: [{
      profile_id: 'demo-profile', cute_name: 'Apple', selected: true, banking: { balance: 61_000_000 },
      members: { [DEMO_UUID]: {
        leveling: { experience: 14236 },
        currencies: { coin_purse: 18_400_000 },
        fairy_soul: { total_collected: 214 },
        accessory_bag_storage: { highest_magical_power: 512, selected_power: 'silky', unlocked_powers: ['silky', 'bloody'] },
        garden_player_data: { copper: 3870 },
        jacobs_contest: { perks: { farming_level_cap: 4 } },
        player_data: {
          experience: { SKILL_FISHING: 5_400_000, SKILL_MINING: 9_000_000, SKILL_FARMING: 2_100_000, SKILL_COMBAT: 7_000_000, SKILL_FORAGING: 900_000,
            SKILL_ENCHANTING: 12_000_000, SKILL_ALCHEMY: 1_400_000, SKILL_TAMING: 3_000_000, SKILL_CARPENTRY: 450_000, SKILL_HUNTING: 60_000 },
          unlocked_coll_tiers: Array.from({ length: 524 }, (_, i) => `X_${i}`),
          crafted_generators: ['WHEAT_1', 'WHEAT_2', 'WHEAT_3', 'COBBLESTONE_1', 'COBBLESTONE_2', 'COBBLESTONE_3', 'COBBLESTONE_4', 'COBBLESTONE_5', 'COBBLESTONE_6', 'COBBLESTONE_7', 'COBBLESTONE_8', 'SNOW_1', 'SNOW_2', 'CLAY_1'],
        },
        slayer: { slayer_bosses: { zombie: { xp: 26_000 }, spider: { xp: 12_000 }, wolf: { xp: 3_000 }, enderman: { xp: 600 } } },
        dungeons: { selected_dungeon_class: 'mage', dungeon_types: { catacombs: { experience: 1_400_000, tier_completions: { 0: 4, 1: 12, 2: 9, 3: 6, 4: 2 } } },
          player_classes: { mage: { experience: 900_000 }, archer: { experience: 120_000 }, healer: { experience: 40_000 } } },
        mining_core: { experience: 410_000, tokens: 16, tokens_spent: 14, selected_pickaxe_ability: 'pickobulus',
          powder_mithril: 1_240_000, powder_spent_mithril: 640_000, powder_gemstone: 860_000, powder_spent_gemstone: 410_000, powder_glacite: 210_000, powder_spent_glacite: 30_000,
          nodes: { mining_speed: 50, mining_fortune: 34, titanium_insanium: 12, pickobulus: 1, mining_speed_boost: 1, efficient_miner: 60, quick_forge: 20, luck_of_the_cave: 20,
            sky_mall: 1, professional: 88, old_school: 12, gem_lover: 9, seasoned_mineman: 40, daily_powder: 1, core_of_the_mountain: 4, great_explorer: 12, keep_it_cool: 5 } },
        skill_tree: { experience: { foraging: 118_000 }, tokens_spent: { forest: 8 }, nodes: { foraging: { sweep: 22, foraging_fortune: 17, luck_of_the_forest: 9, collector: 1, hunters_luck: 4, daily_wishes: 6, axe_toss: 1, center_of_the_forest: 1 } } },
        foraging_core: { whispers: { forest: { total: 310_000, 1: { spent: 241_000 } }, desert: { total: 18_000, 1: { spent: 6_000 } } } },
        bestiary: { kills: { unburried_zombie_30: 1960, graveyard_zombie_1: 190, old_wolf_50: 44, ruin_wolf_15: 820, enderman_50: 2400, nest_endermite_50: 130, obsidian_wither_55: 410,
          emerald_slime_5: 160, lapis_zombie_7: 210, diamond_skeleton_15: 120, diamond_zombie_15: 140, invisible_creeper_3: 12, minos_hunter_15: 3, gaia_construct_85: 1,
          dasher_spider_50: 600, arachne_keeper_100: 12, respawning_skeleton_2: 140, zombie_miner_150: 2, blue_shark_20: 18 } },
        collection: { WHEAT: 46_800, COBBLESTONE: 92_000, RAW_FISH: 18_200, PUMPKIN: 9_100, LOG: 4_700 },
        pets_data: { pets: [{ type: 'SQUID', tier: 'LEGENDARY', exp: 2e6, active: true }, { type: 'SILVERFISH', tier: 'EPIC', exp: 4e5 }, { type: 'SHEEP', tier: 'RARE', exp: 1e5 },
          { type: 'ENDER_DRAGON', tier: 'LEGENDARY', exp: 17_500_000, heldItem: 'PET_ITEM_TIER_BOOST' }, { type: 'BLUE_WHALE', tier: 'LEGENDARY', exp: 21_000_000 },
          { type: 'MITHRIL_GOLEM', tier: 'LEGENDARY', exp: 5_900_000, heldItem: 'PET_ITEM_MINING_SKILL_BOOST_RARE' }, { type: 'ROCK', tier: 'LEGENDARY', exp: 25_400_000 },
          { type: 'BEE', tier: 'RARE', exp: 900_000 }, { type: 'WOLF', tier: 'EPIC', exp: 3_100_000 }, { type: 'RABBIT', tier: 'UNCOMMON', exp: 200_000 }] },
        attributes: { stacks: { solar_power: 9, fortunate_farmer: 6, fortunate_miner: 22, rotten_pickaxe: 8, creature_fisher: 4, hunter: 6, fishing_speed: 3, animal_expertise: 2, cavern_wisdom: 9 } },
        shards: { owned: [{ type: 'FIREFLY', amount_owned: 2 }, { type: 'FLITTER', amount_owned: 5 }] },
        inventory: {
          inv_contents: { data: inventoryBlob([item('LEGEND_ROD', { name: 'Rod of Legends' }), item('POLISHED_TOPAZ_ROD', { name: 'Topaz Rod' }), item('ASPECT_OF_THE_END', { name: 'Aspect of the End' })]) },
          inv_armor: { data: inventoryBlob([item('SPONGE_BOOTS'), item('SPONGE_LEGGINGS'), item('SPONGE_CHESTPLATE'), item('SPONGE_HELMET')]) },
          wardrobe_contents: { data: inventoryBlob([item('DIVER_HELMET'), item('DIVER_CHESTPLATE'), item('MINERAL_HELMET'), item('MINERAL_CHESTPLATE'), item('MINERAL_LEGGINGS'), item('MINERAL_BOOTS'),
            item('ANGLER_HELMET'), item('ANGLER_CHESTPLATE'), item('ANGLER_LEGGINGS'), item('ANGLER_BOOTS'), item('FARM_SUIT_HELMET'), item('FARM_SUIT_CHESTPLATE'), item('FARM_SUIT_LEGGINGS'), item('FARM_SUIT_BOOTS'),
            gear('MELON_HELMET', 'mossy', { pesterminator: 3 }), gear('MELON_CHESTPLATE', 'mossy', { pesterminator: 3 }), gear('MELON_LEGGINGS', 'mossy'), gear('MELON_BOOTS', 'mossy')]) },
          equipment_contents: { data: inventoryBlob([item('ICHTHYIC_BELT'), item('ICHTHYIC_CLOAK'), item('ICHTHYIC_GLOVES')]) },
          ender_chest_contents: { data: inventoryBlob([item('MITHRIL_DRILL_1', { name: 'Mithril Drill SX-R226' }), item('TITANIUM_PICKAXE'), gear('THEORETICAL_HOE_WHEAT_1', 'blessed', { harvesting: 5, cultivating: 6 }, { farming_for_dummies_count: ['int', 2] }), gear('TREECAPITATOR_AXE', 'moil'),
            gear('CANOPY_HELMET'), gear('CANOPY_CHESTPLATE'), gear('CANOPY_LEGGINGS'), gear('CANOPY_BOOTS'), acc('FARMING_TALISMAN', 'Farming Talisman', 'COMMON')]) },
          bag_contents: { talisman_bag: { data: inventoryBlob([
            acc('FEATHER_TALISMAN', 'Feather Talisman', 'COMMON'), acc('SEA_CREATURE_TALISMAN', 'Sea Creature Talisman', 'COMMON'), acc('SPEED_TALISMAN', 'Speed Talisman', 'COMMON'),
            acc('BAT_PERSON_ARTIFACT', 'Bat Person Artifact', 'LEGENDARY'), acc('ENDER_ARTIFACT', 'Ender Artifact', 'EPIC'), acc('INTIMIDATION_RING', 'Intimidation Ring', 'UNCOMMON'),
            acc('WOLF_PAW', 'Wolf Paw', 'UNCOMMON'), acc('ZOMBIE_RING', 'Zombie Ring', 'RARE'),
          ]) } },
        },
      } },
    }],
  };
}

export function demoGarden() {
  return { success: true, garden: {
    garden_experience: 13_200, unlocked_plots_ids: ['beginner_1', 'beginner_2', 'beginner_3', 'beginner_4', 'intermediate_1', 'intermediate_2', 'intermediate_3', 'intermediate_4', 'advanced_1', 'advanced_2', 'advanced_3', 'advanced_4', 'advanced_5', 'advanced_6'],
    resources_collected: { WHEAT: 2_400_000, CARROT_ITEM: 3_100_000, POTATO_ITEM: 2_000_000, PUMPKIN: 1_700_000, SUGAR_CANE: 2_600_000, MELON: 1_400_000, CACTUS: 900_000, 'INK_SACK:3': 800_000, MUSHROOM_COLLECTION: 300_000, NETHER_STALK: 2_200_000 },
    commission_data: { visits: { jacob: 12, liam: 4 }, completed: { jacob: 11, liam: 3 }, total_completed: 214, unique_npcs_served: 82 },
    active_commissions: {
      jacob: { requirement: [{ original_item: 'ENCHANTED_CARROT', original_amount: 64 }], status: 'NOT_STARTED' },
      seraphine: { requirement: [{ original_item: 'ENCHANTED_MELON_BLOCK', original_amount: 3 }], status: 'NOT_STARTED' },
      tia: { requirement: [{ original_item: 'ENCHANTED_HAY_BALE', original_amount: 12 }], status: 'NOT_STARTED' },
      liam: { requirement: [{ original_item: 'BOX_OF_SEEDS', original_amount: 9 }], status: 'NOT_STARTED' },
    },
    composter_data: { compost_items: 212, upgrades: { speed: 18, multi_drop: 14, fuel_cap: 6, organic_matter_cap: 6, cost_reduction: 9 } },
    crop_upgrade_levels: { WHEAT: 6, CARROT_ITEM: 5, POTATO_ITEM: 4, NETHER_STALK: 3 },
  } };
}

// Used only when the live election API can't be reached in demo mode.
export function demoElection() {
  return { success: true, mayor: { key: 'dungeons', name: 'Paul',
    perks: [{ name: 'Marauder', description: 'Dungeon reward chests are 20% cheaper.' }, { name: 'EZPZ', description: 'Gain 10 bonus score on dungeon runs.' }, { name: 'Benediction', description: 'Blessings are 25% stronger.' }],
    minister: { key: 'mythological', name: 'Diana', perk: { name: 'Mythological Ritual', description: 'Diana will sell the Griffin Pet, which lets you find Mythological Creatures.' } },
    election: { year: 455 } } };
}

// 35 days of made-up snapshots ending at today's real numbers, so the history tab has something to show in demo mode.
export function demoHistory(today) {
  const out = [];
  const now = new Date();
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const weekday = (now.getDay() + 6) % 7; // 0 = Monday
  for (let i = 34; i >= 0; i--) {
    if (i === weekday + 5) continue; // last Wednesday the planner was not opened
    const w = Math.max(0, Math.ceil((i - weekday) / 7)); // whole weeks back; 0 = this week
    const d = new Date(now); d.setDate(now.getDate() - i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const back = i === 0 ? 0 : Math.round(i * 33 + (i > weekday + 7 ? 70 : (i - weekday) * 10) * (i > weekday ? 1 : 0) + rnd() * 20);
    out.push({ ...today, date, sbXp: today.sbXp - back, coins: Math.round(today.coins * (1 - i * 0.012 + (i === weekday + 3 ? -0.09 : 0))), mp: Math.max(0, (today.mp || 0) - Math.floor(i / 6) * 5),
      catacombs: today.catacombs == null ? null : today.catacombs - (i > weekday + 1 ? 1 : 0), shardLevels: today.shardLevels == null ? null : Math.max(0, today.shardLevels - w * 3),
      perkLevels: today.perkLevels == null ? null : today.perkLevels - w * 11, bestiaryTiers: today.bestiaryTiers == null ? null : Math.max(0, today.bestiaryTiers - w * 4),
      skills: today.skills && { ...today.skills, farm: today.skills.farm - (i > weekday + 2 ? 1 : 0), mine: today.skills.mine - (i > weekday + 9 ? 1 : 0) },
      skillAvg: today.skillAvg != null ? Math.round((today.skillAvg - i * 0.03) * 100) / 100 : null });
  }
  return out;
}

export function demoMuseum() {
  const d = { donated_time: 1700000000000 };
  return { success: true, members: { [DEMO_UUID]: { items: { ASPECT_OF_THE_END: d, ANGLER: d, SPONGE: d, MITHRIL_PICKAXE: d, ROGUE_SWORD: d }, special: [] } } };
}

// Offline sample prices, used only in demo mode when the live price APIs can't be reached.
export function demoBazaar() {
  const p = (buy, sell) => ({ quick_status: { buyPrice: buy, sellPrice: sell }, buy_summary: [{ pricePerUnit: buy }], sell_summary: [{ pricePerUnit: sell }] });
  const rows = { ENCHANTED_SHARK_FIN: [1_050_000, 980_000], GREAT_WHITE_SHARK_TOOTH: [8_500_000, 8_100_000], SHARK_FIN: [6_000, 5_500], RECOMBOBULATOR_3000: [7_100_000, 6_800_000],
    ENCHANTED_COBBLESTONE: [260, 230], COBBLESTONE: [1.6, 1.2], ENCHANTED_WHEAT: [240, 210], WHEAT: [1.6, 1.3], ENCHANTED_FEATHER: [900, 820], FEATHER: [5, 4], EMERALD: [6, 5],
    ENCHANTED_EMERALD: [1_100, 950], SNOW_BALL: [2, 1.5], SNOW_BLOCK: [9, 7], ENCHANTED_SNOW_BLOCK: [1_500, 1_300], CLAY_BALL: [4, 3], ENCHANTED_CLAY_BALL: [700, 600],
    MAGMA_FISH: [1_100, 900], ENCHANTED_SPONGE: [4_500, 4_100], SPONGE: [30, 25], PRISMARINE_SHARD: [8, 6], ENCHANTED_PRISMARINE_SHARD: [1_400, 1_200], MITHRIL_ORE: [12, 10],
    ENCHANTED_MITHRIL: [2_000, 1_800], REFINED_MITHRIL: [330_000, 300_000], TITANIUM_ORE: [3_500, 3_200], REFINED_TITANIUM: [1_100_000, 1_000_000], ENCHANTED_IRON: [800, 700], IRON_INGOT: [5, 4],
    ENCHANTED_GOLD: [800, 700], GOLD_INGOT: [5, 4], ENCHANTED_RAW_FISH: [900, 800], RAW_FISH: [6, 5], ENCHANTED_RAW_SALMON: [1_300, 1_100], ENCHANTED_PUMPKIN: [600, 500] };
  return { products: Object.fromEntries(Object.entries(rows).map(([k, [b, s]]) => [k, p(b, s)])) };
}
export const DEMO_LOWEST_BIN = { ROD_OF_THE_SEA: 60_000_000, DIVER_LEGGINGS: 1_400_000, DIVER_BOOTS: 1_100_000, SHARK_SCALE_HELMET: 7_400_000, SHARK_SCALE_CHESTPLATE: 9_800_000,
  SHARK_SCALE_LEGGINGS: 8_900_000, SHARK_SCALE_BOOTS: 7_000_000, MAGMA_ROD: 1_900_000, FINWAVE_BELT: 900_000, FINWAVE_CLOAK: 1_100_000, FINWAVE_GLOVES: 950_000,
  HUNTER_TALISMAN: 95_000, CANDY_RING: 260_000, TREASURE_TALISMAN: 1_900_000, CAT_TALISMAN: 140_000, MITHRIL_DRILL_2: 9_000_000, TITANIUM_DRILL_1: 21_500_000,
  GLACITE_HELMET: 2_000_000, GLACITE_CHESTPLATE: 3_000_000, GLACITE_LEGGINGS: 2_600_000, GLACITE_BOOTS: 1_900_000, JUNGLE_AXE: 60_000, JUJU_SHORTBOW: 12_000_000,
  SPEEDY_LINE: 1_100_000, HOTSPOT_HOOK: 3_400_000, HOTSPOT_SINKER: 2_200_000, TITAN_LINE: 18_000_000, TREASURE_HOOK: 22_000_000, FARM_ARMOR_HELMET: 9_000, MELON_HELMET: 300_000,
  MELON_CHESTPLATE: 500_000, MELON_LEGGINGS: 400_000, MELON_BOOTS: 250_000, THEORETICAL_HOE_WHEAT_2: 1_000_000, FIG_AXE: 3_000_000, HYPERION: 900_000_000 };
