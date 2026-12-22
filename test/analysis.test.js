import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeInventory } from '../src/lib/nbt.js';
import { levelFromXp } from '../src/lib/levels.js';
import { buildPriceBook } from '../src/sources/prices.js';
import { makeProfiles, makeBazaar, LOWEST_BIN, UUID } from './fixtures/make-profile.js';
import { inventoryBlob, item } from '../src/lib/nbt-writer.js';

const NEU = process.env.SBD_NEU_DIR;
const hasNeu = NEU && fs.existsSync(`${NEU}/items`);

test('NBT inventory decode', () => {
  const items = decodeInventory(inventoryBlob([item('HYPERION', { name: 'Hyperion', extra: { rarity_upgrades: ['int', 1] } })]));
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'HYPERION');
  assert.equal(items[0].recomb, true);
});

test('level math', () => {
  const t = [50, 125, 200];
  assert.deepEqual(levelFromXp(175, t).level, 2);
  assert.equal(levelFromXp(10_000, t).maxed, true);
});

test('price book picks bazaar insta-buy, then lowest BIN', () => {
  const pb = buildPriceBook({ bazaar: makeBazaar(), lowestBin: LOWEST_BIN, itemsResource: null });
  assert.deepEqual(pb.buy('ENCHANTED_SHARK_FIN').source, 'bazaar');
  assert.equal(pb.buy('LEGEND_ROD').unit, 4_000_000);
  assert.equal(pb.buy('NOPE'), null);
});

test('full analysis on a fake profile', { skip: !hasNeu && 'set SBD_NEU_DIR to a NEU repo checkout' }, async () => {
  const { loadNeu } = await import('../src/sources/neu.js');
  const { analyze } = await import('../src/analysis/index.js');
  const neu = await loadNeu(NEU);
  const prices = buildPriceBook({ bazaar: makeBazaar(), lowestBin: LOWEST_BIN, itemsResource: null });
  const out = analyze({ profilesResp: makeProfiles(), uuid: UUID, name: 'Tester', neu, prices, collectionsResource: null,
    cfg: { targetLevel: 200, targetDays: 30 } });

  assert.equal(out.summary.sbLevel, 123);
  assert.equal(out.plan.gapXp, 20000 - 12345);
  const fishing = out.gear.find((a) => a.key === 'fishing');
  const rod = fishing.ladders.find((l) => l.key === 'water_rod');
  assert.equal(rod.current.label, 'Rod of Champions');
  assert.equal(rod.next[0].ids[0], 'LEGEND_ROD');
  const armor = fishing.ladders.find((l) => l.key === 'fishing_armor');
  assert.equal(armor.current.label, 'Sponge');
  assert.equal(armor.next[0].label, 'Diver');
  // Rod of the Sea: craft (4 fins + 4 teeth + Legend rod) = 4*30k + 4*500k + 4M = 6.12M  < 60M BIN
  const sea = rod.next.find((n) => n.ids[0] === 'ROD_OF_THE_SEA').missing[0];
  assert.equal(sea.best.method, 'craft');
  assert.ok(Math.abs(sea.best.unit - 6_120_000) < 1);
  // Accessories: owns Feather Talisman, so Feather Ring is an upgrade with partial MP gain
  const ring = out.accessories.buyAll.find((a) => a.id === 'FEATHER_RING' || a.id === 'FEATHER_ARTIFACT');
  assert.ok(ring, 'feather upgrade suggested');
  assert.ok(ring.replaces.includes('Feather Talisman'));
  assert.ok(out.minions.next.length > 0);
  assert.ok(out.plan.buyable.cheapest.length > 0);
  // New tabs: present even without garden or election data
  assert.equal(out.garden.available, false);
  assert.equal(out.mayor.available, false);
  assert.equal(out.pets.score, 5); // one Legendary Squid, not max level
  assert.ok(out.magicalPower.goals.mana.best.name);
  assert.equal(out.hotm.tier, tierOf(120_000));
});
const tierOf = (xp) => { const t = [3000, 9000, 25000, 60000, 100000, 150000, 210000, 290000, 400000]; let i = 0; while (i < t.length && xp >= t[i]) xp -= t[i++]; return i + 1; };

test('demo profile: museum, slayers, owned upgrade ingredient is free', { skip: !hasNeu && 'set SBD_NEU_DIR to a NEU repo checkout' }, async () => {
  const { loadNeu } = await import('../src/sources/neu.js');
  const { analyze } = await import('../src/analysis/index.js');
  const demo = await import('../src/demo/demo-data.js');
  const neu = await loadNeu(NEU);
  const prices = buildPriceBook({ bazaar: demo.demoBazaar(), lowestBin: demo.DEMO_LOWEST_BIN, itemsResource: null });
  const out = analyze({ profilesResp: demo.demoProfiles(), museumResp: demo.demoMuseum(), uuid: demo.DEMO_UUID, name: 'Demo', neu, prices,
    collectionsResource: null, cfg: { targetLevel: 200, targetDays: 30 } });
  // Owns Rod of Legends → Rod of the Sea craft = 4 fins + 4 teeth only.
  const rod = out.gear.find((a) => a.key === 'fishing').ladders.find((l) => l.key === 'water_rod').next[0].missing[0];
  assert.equal(rod.id, 'ROD_OF_THE_SEA');
  assert.equal(rod.best.method, 'craft');
  assert.ok(rod.best.unit <= 4 * 1_050_000 + 4 * 8_500_000, `craft cost ${rod.best.unit}`);
  assert.equal(rod.craft.parts.find((p) => p.id === "LEGEND_ROD").method, "owned");
  // Museum: owned-but-not-donated items are suggested for free.
  assert.ok(out.museum.ownedNotDonated.some((m) => m.id === 'POLISHED_TOPAZ_ROD'));
  assert.ok(!out.museum.ownedNotDonated.some((m) => m.id === 'ASPECT_OF_THE_END'), 'already donated');
  // NPC shop beats stale villager trade data.
  const skel = out.accessories.buyAll.find((a) => a.id === 'SKELETON_TALISMAN');
  assert.equal(skel.method, 'npc');
  assert.equal(out.slayers.length, 6);
  assert.ok(out.plan.today.items.length > 0);
});
