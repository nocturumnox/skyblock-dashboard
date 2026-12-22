import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sbxpBreakdown } from '../src/analysis/sbxp.js';

const empty = () => ({ skills: {}, dungeons: { catacombs: { level: 0 }, classes: {}, floors: {}, mmFloors: {} }, slayers: {},
  magicalPower: 0, fairySouls: 0, unlockedCollTiers: [], craftedMinions: [], pets: [], sbXp: 0 });

test('slayer levels 6-9 count (Fandom: 100, 125, 150, 150)', () => {
  const s = empty(); s.slayers = { zombie: { level: 9 }, spider: { level: 6 } };
  const slayer = sbxpBreakdown(s).categories.find((c) => c.key === 'slayer');
  assert.equal(slayer.earned, 720 + 295);
});

test('fairy soul cap follows NEU soul count, caps never below earned', () => {
  const s = empty(); s.fairySouls = 290; s.magicalPower = 2500;
  const cats = sbxpBreakdown(s, { maxSouls: 295 }).categories;
  assert.equal(cats.find((c) => c.key === 'fairySouls').max, 590);
  assert.equal(cats.find((c) => c.key === 'accessories').max, 2500);
});
