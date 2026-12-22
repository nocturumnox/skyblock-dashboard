import { inventoryBlob, item } from '../../src/lib/nbt-writer.js';

export const UUID = '0123456789abcdef0123456789abcdef';
export function makeProfiles() {
  return {
    success: true,
    profiles: [{
      profile_id: 'p1', cute_name: 'Apple', selected: true, banking: { balance: 50_000_000 },
      members: { [UUID]: {
        leveling: { experience: 12345 },
        currencies: { coin_purse: 20_000_000 },
        fairy_soul: { total_collected: 150 },
        accessory_bag_storage: { highest_magical_power: 400 },
        player_data: {
          experience: { SKILL_FISHING: 5_000_000, SKILL_MINING: 10_000_000, SKILL_FARMING: 2_000_000, SKILL_COMBAT: 15_000_000, SKILL_FORAGING: 300_000, SKILL_ENCHANTING: 20_000_000, SKILL_ALCHEMY: 1_000_000, SKILL_TAMING: 3_000_000, SKILL_CARPENTRY: 500_000 },
          unlocked_coll_tiers: ['WHEAT_1', 'WHEAT_2', 'COBBLESTONE_1'],
          crafted_generators: ['WHEAT_1', 'WHEAT_2', 'COBBLESTONE_1'],
        },
        slayer: { slayer_bosses: { zombie: { xp: 25_000, boss_kills_tier_2: 10 } } },
        dungeons: { dungeon_types: { catacombs: { experience: 2_000_000, tier_completions: { 0: 3, 1: 5, 2: 2 } } }, player_classes: { mage: { experience: 500_000 } } },
        mining_core: { experience: 120_000 },
        collection: { WHEAT: 1200, COBBLESTONE: 60 },
        pets_data: { pets: [{ type: 'SQUID', tier: 'LEGENDARY', exp: 1e6, active: true }] },
        inventory: {
          inv_contents: { data: inventoryBlob([item('CHAMP_ROD', { name: 'Rod of Champions' })]) },
          inv_armor: { data: inventoryBlob([item('SPONGE_BOOTS'), item('SPONGE_LEGGINGS'), item('SPONGE_CHESTPLATE'), item('SPONGE_HELMET')]) },
          bag_contents: { talisman_bag: { data: inventoryBlob([
            item('FEATHER_TALISMAN', { name: 'Feather Talisman', lore: ['', 'COMMON ACCESSORY'] }),
            item('SEA_CREATURE_TALISMAN', { name: 'Sea Creature Talisman', lore: ['', 'UNCOMMON ACCESSORY'] }),
          ]) } },
        },
      } },
    }],
  };
}

export function makeBazaar() {
  const p = (buy, sell) => ({ quick_status: { buyPrice: buy, sellPrice: sell }, buy_summary: [{ pricePerUnit: buy }], sell_summary: [{ pricePerUnit: sell }] });
  return { products: {
    ENCHANTED_SHARK_FIN: p(30_000, 25_000), GREAT_WHITE_SHARK_TOOTH: p(500_000, 450_000), ENCHANTED_WHEAT: p(250, 200), WHEAT: p(2, 1.5),
    ENCHANTED_COBBLESTONE: p(250, 200), COBBLESTONE: p(1.5, 1), RECOMBOBULATOR_3000: p(7_000_000, 6_500_000), FEATHER: p(5, 3),
    ENCHANTED_FEATHER: p(900, 800), MAGMA_LORD_FRAGMENT: p(2_000_000, 1_800_000),
  } };
}
export const LOWEST_BIN = { LEGEND_ROD: 4_000_000, ROD_OF_THE_SEA: 60_000_000, DIVER_HELMET: 1_000_000, FEATHER_RING: 50_000, FEATHER_ARTIFACT: 2_000_000 };
