import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mpMultiplier, powerValue } from '../src/analysis/magicalpower.js';
import { perkCost, tierFromXp } from '../src/analysis/hotm.js';
import { petLevel, petScore } from '../src/analysis/pets.js';
import { familyTier, bestiaryReport } from '../src/analysis/bestiary.js';
import { gardenReport } from '../src/analysis/garden.js';
import { mayorReport } from '../src/analysis/mayor.js';

test('Magical Power multiplier matches the wiki formula', () => {
  assert.equal(mpMultiplier(0), 0);
  assert.ok(Math.abs(mpMultiplier(512) - 18.85) < 0.01);
  // Sighted: +36 int base (multiplied) and no flat int bonus
  const sighted = { base: { int: 36 }, unique: { ad: 3 } };
  assert.equal(Math.round(powerValue(sighted, 'mana', 512)), Math.round(36 * mpMultiplier(512)));
});

test('HotM perk cost and tier math', () => {
  assert.equal(perkCost('(pow (+ level 2) 3)', 1), 27); // Mining Speed 1 → 2 costs 27 Mithril (wiki: (n+1)^3, n = 2)
  assert.equal(perkCost('(pow (+ level 2) 3.05)', 34), Math.floor(36 ** 3.05));
  assert.equal(perkCost('0', 0), null);
  assert.equal(tierFromXp(0).tier, 1);
  assert.equal(tierFromXp(347_000).tier, 7);
  assert.equal(tierFromXp(1_247_000).maxed, true);
});

test('pet level and Pet Score', () => {
  const pc = JSON.parse(fs.readFileSync(new URL('./fixtures/pets-constants.json', import.meta.url), 'utf8'));
  assert.equal(petLevel({ type: 'ROCK', tier: 'LEGENDARY', exp: 25_353_230 }, pc).level, 100);
  assert.equal(petLevel({ type: 'ROCK', tier: 'LEGENDARY', exp: 25_353_229 }, pc).level, 99);
  const { score } = petScore([{ type: 'ROCK', tier: 'LEGENDARY', exp: 3e7 }, { type: 'BEE', tier: 'RARE', exp: 0 }, { type: 'BEE', tier: 'COMMON', exp: 0 }], pc);
  assert.equal(score, 5 + 1 + 3); // legendary + max level bonus, best Bee counts once
});

test('bestiary tiers stop at the family cap', () => {
  assert.deepEqual(familyTier(0, [20, 40, 60, 100], 60), { tier: 0, max: 3, next: 20 });
  assert.deepEqual(familyTier(45, [20, 40, 60, 100], 60), { tier: 2, max: 3, next: 60 });
  assert.equal(familyTier(500, [20, 40, 60, 100], 60).next, null);
  const neu = { constants: { bestiary: { brackets: { 1: [1, 5, 10] }, hub: { name: '§aHub', mobs: [{ name: '§aZombie', mobs: ['zombie_1'], cap: 10, bracket: 1 }] },
    fishing: { name: 'Fishing', hasSubcategories: true, lava: { name: 'Lava', mobs: [{ name: 'Eel', mobs: ['eel_1'], cap: 5, bracket: 1 }] } } } } };
  const r = bestiaryReport({ summary: { bestiary: { kills: { zombie_1: 6, eel_1: 1 } } }, neu });
  assert.equal(r.tiers, 3);
  assert.equal(r.islands.find((i) => i.key === 'fishing.lava').name, 'Fishing: Lava');
});

test('garden level, milestones and composter order', () => {
  const neu = { item: () => null, constants: { garden: { garden_exp: [0, 70, 70, 140], crop_milestones: { WHEAT: [30, 50, 80] },
    plot_costs: { beginner: [{ item: 'COMPOST', amount: 1 }, { item: 'COMPOST', amount: 2 }] }, visitors: { jacob: 'UNCOMMON' },
    composter_upgrades: { speed: { 1: { copper: 100, items: { enchanted_wheat: 128 } } } } } } };
  const coster = { cost: (id) => ({ ENCHANTED_WHEAT: { unit: 200 }, COMPOST: { unit: 1000 }, ENCHANTED_CARROT: { unit: 300 } }[id] || null) };
  const gardenResp = { garden: { garden_experience: 150, resources_collected: { WHEAT: 90 }, unlocked_plots_ids: ['beginner_1'],
    composter_data: { upgrades: {} }, commission_data: { completed: {} }, active_commissions: { jacob: { requirement: [{ original_item: 'ENCHANTED_CARROT', original_amount: 10 }] } } } };
  const g = gardenReport({ gardenResp, summary: { gardenPlayer: { copper: 5 } }, neu, coster });
  assert.equal(g.level, 3);
  assert.equal(g.crops[0].milestone, 2);
  assert.equal(g.nextPlot.unit, 2000);
  assert.equal(g.visitors[0].cost, 3000);
  assert.equal(g.composterNext, 'speed');
  assert.equal(g.composter[0].next.unit, 25_600);
  assert.equal(gardenReport({ gardenResp: null, summary: {}, neu, coster }).available, false);
});

test('mayor tips follow the perks and the profile', () => {
  const electionResp = { mayor: { name: 'Paul', perks: [{ name: 'EZPZ', description: '' }, { name: 'Unknown Perk', description: '§aSomething new.' }],
    minister: { name: 'Diana', perk: { name: 'Mythological Ritual', description: '' } } } };
  const r = mayorReport({ electionResp, analysis: { dungeons: { missingFirstClears: [{ id: 'F6', xp: 30 }] }, pets: { ownsGriffin: false } } });
  assert.ok(r.tips.find((t) => t.perk === 'EZPZ').text.includes('+30 SkyBlock XP'));
  assert.equal(r.tips.find((t) => t.perk === 'Unknown Perk').text, 'Something new.');
  assert.ok(r.tips.some((t) => t.area === 'pets' && t.text.includes('Griffin')));
  assert.ok(!r.waitFor.some((w) => w.name === 'Diana'));
  assert.equal(mayorReport({ electionResp: null }).available, false);
});

test('history keeps one snapshot a day and works out the pace', async () => {
  process.env.SBD_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-hist-'));
  const { saveSnapshot, historyReport } = await import(`../src/history.js?${Date.now()}`);
  saveSnapshot('u1', 'p1', { date: '2026-12-01', sbXp: 10_000 });
  saveSnapshot('u1', 'p1', { date: '2026-12-11', sbXp: 10_400 });
  const all = saveSnapshot('u1', 'p1', { date: '2026-12-11', sbXp: 10_500 });
  assert.equal(all.length, 2);
  const h = historyReport(all);
  assert.equal(h.pace, 50);
  assert.equal(h.projected, 12_000);
  assert.equal(h.left, h.maxXp - 10_500);
  assert.equal(h.daysToMax, Math.ceil(h.left / 50));
  assert.equal(historyReport([{ date: '2026-12-01', sbXp: 70_000 }]).left, 0); // never below what the player has
});
