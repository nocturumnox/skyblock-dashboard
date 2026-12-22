import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPriceBook } from '../src/sources/prices.js';
import { makeBazaar, LOWEST_BIN } from './fixtures/make-profile.js';

const NEU = process.env.SBD_NEU_DIR;
const hasNeu = NEU && fs.existsSync(`${NEU}/items`);
const UUID = '0123456789abcdef0123456789abcdef';

// Trimmed responses in the shape of SkyCrypt's /api/stats, /api/combined and /api/inventory (Dec 2026 backend).
const stats = {
  username: 'Tester', uuid: UUID, profile_id: 'p1', profile_cute_name: 'Apple', selected: true, game_mode: '',
  profiles: [{ profile_id: 'p1', cute_name: 'Apple', selected: true }, { profile_id: 'p2', cute_name: 'Banana', selected: false }],
  skills: { skills: { fishing: { xp: 5_000_000, level: 30, levelCap: 50 }, farming: { xp: 2_000_000, levelCap: 55 }, combat: { xp: 15_000_000, levelCap: 60 }, taming: { xp: 3_000_000, levelCap: 50 } } },
  skyblock_level: { xp: 12345, level: 123 },
  purse: 20_000_000, bank: 50_000_000, fairySouls: { found: 150, total: 295 },
};
const combined = {
  gear: {
    armor: { armor: [{ display_name: '§9Sponge Helmet' }, { display_name: 'Sponge Chestplate' }, { display_name: 'Sponge Leggings' }, { display_name: 'Sponge Boots' }] },
    equipment: { equipment: [] }, wardrobe: [], weapons: { weapons: [] },
  },
  accessories: {
    magicalPower: { total: 400 }, selectedPower: 'silky',
    accessories: [{ display_name: '§fFeather Talisman', lore: ['', 'COMMON ACCESSORY'] }, { display_name: 'Sea Creature Talisman' }],
  },
  pets: { pets: [{ type: 'SQUID', rarity: 'legendary', level: 80, active: true, display_name: 'Squid' }] },
  slayers: { data: { zombie: { level: { xp: 25_000, level: 6 }, kills: { 1: 0, 2: 0, 3: 10, 4: 0, 5: 0, total: 10 } } } },
  dungeons: {
    level: { xp: 2_000_000 },
    classes: { selectedClass: 'mage', classes: { mage: { xp: 500_000 } } },
    catacombs: [{ name: 'Entrance', stats: { tier_completions: 3 } }, { name: 'Floor 1', stats: { tier_completions: 5 } }, { name: 'Floor 2', stats: { tier_completions: 2 } }],
    master_catacombs: [{ name: 'Floor 1', stats: {} }],
  },
  skills: { mining: { level: { xp: 120_000 } } },
  collections: { categories: { farming: { items: [{ id: 'WHEAT', amount: 1200, totalAmount: 1200, tier: 2 }] }, mining: { items: [{ id: 'COBBLESTONE', amount: 60, totalAmount: 60, tier: 1 }] } } },
  minions: { minions: { farming: { minions: [{ name: 'Wheat Minion', tiers: [1, 2] }] }, mining: { minions: [{ name: 'Cobblestone Minion', tiers: [1] }, { name: 'End Stone Minion', tiers: [] }] } } },
};
const inventory = [
  { name: 'Inventory', items: [{ display_name: '§6Rod of Champions' }, {}] },
  { name: 'Backpack', items: [{ display_name: 'Medium Backpack', containsItems: [{ display_name: 'Enchanted Shark Fin', Count: 4 }] }] },
  { name: 'Museum', items: [{ display_name: 'Weapons', containsItems: [
    { display_name: 'Aspect of the End' },
    { display_name: 'Hyperion', texture_path: 'https://sky.shiiyu.moe/api/item/GRAY_DYE', lore: ['§7Click on this item in your', '§7inventory to add it to your'] },
  ] }] },
];

test('SkyCrypt name matching drops reforges and stars', { skip: !hasNeu && 'set SBD_NEU_DIR to a NEU repo checkout' }, async () => {
  const { loadNeu } = await import('../src/sources/neu.js');
  const { nameIndex, matchName, convertItem } = await import('../src/analysis/skycrypt-adapter.js');
  const neu = await loadNeu(NEU);
  const idx = nameIndex(neu);
  assert.equal(matchName('§dHeroic Hyperion §6✪✪✪✪✪§c➎', idx)?.id, 'HYPERION');
  assert.equal(matchName('Withered Dark Claymore', idx)?.id, 'DARK_CLAYMORE');
  assert.equal(convertItem({ display_name: 'Heroic Hyperion ✪✪✪✪✪➋', recombobulated: true }, idx).stars, 7);
  assert.equal(convertItem({ display_name: '[Lvl 100] Ender Dragon' }, idx), null);
});

test('SkyCrypt data runs through the full analysis', { skip: !hasNeu && 'set SBD_NEU_DIR to a NEU repo checkout' }, async () => {
  const { loadNeu } = await import('../src/sources/neu.js');
  const { analyze } = await import('../src/analysis/index.js');
  const { fromSkycrypt } = await import('../src/analysis/skycrypt-adapter.js');
  const neu = await loadNeu(NEU);
  const { profilesResp, museumResp } = fromSkycrypt({ stats, combined, inventory, uuid: UUID, neu });
  const m = profilesResp.profiles[0].members[UUID];
  assert.deepEqual(m.player_data.crafted_generators.sort(), ['COBBLESTONE_1', 'WHEAT_1', 'WHEAT_2']);
  assert.deepEqual(m.player_data.unlocked_coll_tiers.sort(), ['COBBLESTONE_1', 'WHEAT_1', 'WHEAT_2']);
  assert.equal(m.slayer.slayer_bosses.zombie.boss_kills_tier_2, 10);
  assert.ok(museumResp.members[UUID].items.ASPECT_OF_THE_END, 'donated item seen');
  assert.ok(!museumResp.members[UUID].items.HYPERION, 'missing placeholder ignored');

  const prices = buildPriceBook({ bazaar: makeBazaar(), lowestBin: LOWEST_BIN, itemsResource: null });
  const out = analyze({ profilesResp, museumResp, uuid: UUID, name: 'Tester', neu, prices, collectionsResource: null, cfg: { targetLevel: 200, targetDays: 30 } });
  assert.equal(out.summary.sbLevel, 123);
  assert.equal(out.summary.bank, 50_000_000);
  assert.equal(out.summary.caps.farming, 55);
  assert.equal(out.summary.dungeons.floors['1'], 5);
  assert.equal(out.profiles.length, 2);
  const fishing = out.gear.find((a) => a.key === 'fishing');
  assert.equal(fishing.ladders.find((l) => l.key === 'water_rod').current.label, 'Rod of Champions');
  assert.equal(fishing.ladders.find((l) => l.key === 'fishing_armor').current.label, 'Sponge');
  assert.ok(out.summary.inventoryCounts.backpacks >= 2, 'backpack and its contents');
  const ring = out.accessories.buyAll.find((a) => a.id === 'FEATHER_RING' || a.id === 'FEATHER_ARTIFACT');
  assert.ok(ring && ring.replaces.includes('Feather Talisman'));
  assert.ok(out.museum.apiOn);
});
