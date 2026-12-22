import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skillPlan, slotOf, rarityOf } from '../src/analysis/skillplan.js';

// A tiny NEU repo: one hoe, one book, one reforge stone, one attribute, one pet.
const items = new Map(Object.entries({
  HOE: { id: 'HOE', name: 'Test Hoe', type: 'FARMING TOOL', rarity: 'RARE', stats: { 'Farming Fortune': 10 }, lore: [] },
  'HARVESTING;6': { id: 'HARVESTING;6', name: 'Harvesting', lore: ['§7Grants §6+75 Farming Fortune§7.'] },
  'HARVESTING;5': { id: 'HARVESTING;5', name: 'Harvesting', lore: ['§7Grants §6+62.5 Farming Fortune§7.'] },
  STONE: { id: 'STONE', name: 'Test Stone', lore: [] },
  'ATTRIBUTE_SHARD_FARMER;1': { id: 'x', name: 'x', lore: ['§7Grants §6+2.5 Farming Fortune§7.', '§7You can Syphon'] },
}));
const neu = {
  items, item: (id) => items.get(id), name: (id) => items.get(id)?.name || id,
  constants: {
    pets: { pet_rarity_offset: { LEGENDARY: 0 }, pet_levels: Array(200).fill(100), custom_pet_leveling: {}, id_to_display_name: { ELEPHANT: 'Elephant' } },
    petnums: { ELEPHANT: { LEGENDARY: { 1: { otherNums: [0, 0, 1.5], statNums: {} }, 100: { otherNums: [0, 0, 150], statNums: {} } } } },
    reforges: { Blessed: { reforgeName: 'Blessed', reforgeStats: { RARE: { farming_fortune: 5 } } } },
    reforgestones: { STONE: { internalName: 'STONE', reforgeName: 'Bountiful', itemTypes: 'HOE/FARMING_TOOL', reforgeStats: { RARE: { farming_fortune: 9 } }, reforgeCosts: { RARE: 1000 } } },
    attribute_shards: { attributes: [{ internalName: 'ATTRIBUTE_SHARD_FARMER;1', abilityName: 'Fortunate Farmer', displayName: 'Fly', rarity: 'COMMON', bazaarName: 'SHARD_FLY' }],
      attribute_levelling: { COMMON: [1, 3, 5, 6, 7, 8, 10, 14, 18, 24] } },
    leveling: { leveling_xp: [50, 125] },
  },
};
const price = { ENCHANTMENT_HARVESTING_6: 1e6, STONE: 2e5, SHARD_FLY: 1e4, 'ELEPHANT;4': 15e6 };
const prices = { buy: (id) => (price[id] ? { unit: price[id], source: id.includes(';') ? 'ah' : 'bazaar' } : null) };
const run = (over = {}) => skillPlan({ neu, prices, coster: { cost: () => null }, owned: new Set(), summary: {
  items: { inventory: [{ id: 'HOE', lore: [], enchants: { harvesting: 5 }, reforge: 'blessed', gems: {}, dummies: 0 }] }, skills: { FARMING: { level: 23, cap: 54, xp: 1 } },
  pets: [], hotm: { level: 1 }, apiFlags: { inventory: true }, attributeStacks: { farmer: 4 }, shardsOwned: [{ type: 'FLY', amount_owned: 8 }], ...over } });
const row = (p, re) => p.rows.find((r) => re.test(r.id));

test('current stat adds up gear, reforge, enchant and attribute', () => {
  const s = run().stats.FF;
  assert.equal(s.now, 23 * 4 + 10 + 5 + 62.5 + 2 * 2.5); // Farming 23 gives 4 each, 4 shards = level II
});

test('gains are the difference to what is already on the item', () => {
  const p = run();
  assert.equal(row(p, /^ench-.*HARVESTING-6/).g, 12.5);
  const ref = row(p, /^reforge-/);
  assert.equal(ref.g, 4); assert.equal(ref.c, 201_000); assert.match(ref.t, /Replaces Blessed/);
});

test('attributes go to level V first, minus shards already used or stored', () => {
  const p = run(); const a = row(p, /^attr-/);
  assert.equal(a.g, 7.5); assert.equal(a.c, (22 - 4 - 8) * 1e4);
  assert.equal(row(run({ attributeStacks: { farmer: 22 } }), /^attr-farmer-10/).g, 12.5);
  assert.equal(run({ attributeStacks: null }).known.attributes, false);
});

test('a pet only counts for what it adds, and disappears once owned', () => {
  assert.equal(row(run(), /^pet-ELEPHANT/).g, 150);
  const mine = run({ pets: [{ type: 'ELEPHANT', tier: 'LEGENDARY', exp: 1e9 }] });
  assert.equal(row(mine, /^pet-ELEPHANT/), undefined);
  assert.ok(mine.stats.FF.parts.some(([l, v]) => l === 'Pet Elephant' && v === 150));
});

test('slots and rarities', () => {
  assert.deepEqual(slotOf('DUNGEON HELMET'), { group: 'armor', slot: 'HELMET' });
  assert.deepEqual(slotOf('GLOVES'), slotOf('BRACELET'));
  assert.equal(rarityOf({ id: 'HOE', recomb: true }, neu), 'EPIC');
  assert.equal(rarityOf({ id: 'HOE', lore: ['§d§l§ka§r §d§lMYTHIC HOE §ka'] }, neu), 'MYTHIC');
});
