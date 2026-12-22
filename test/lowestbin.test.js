import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inventoryBlob, item } from '../src/lib/nbt-writer.js';

process.env.SBD_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-lb-'));
const lb = await import('../src/sources/lowestbin.js');
const { invalidate } = await import('../src/cache.js');

const bigFeed = (extra = {}) => {
  const o = { ...extra };
  for (let i = 0; i < 150; i++) o[`ITEM_${i}`] = 1000 + i;
  return o;
};
const fresh = () => { invalidate(''); lb.resetLowestBinState(); fs.rmSync(path.join(process.env.SBD_CACHE_DIR, 'http'), { recursive: true, force: true }); };

test('feed keys map to NEU names', () => {
  assert.equal(lb.neuKey('HYPERION'), 'HYPERION');
  assert.equal(lb.neuKey('ENCHANTED_BOOK-ULTIMATE_WISE-5'), 'ULTIMATE_WISE;5');
  assert.equal(lb.neuKey('PET-ENDER_DRAGON-LEGENDARY'), 'ENDER_DRAGON;4');
  assert.equal(lb.neuKey('RUNE-MUSIC-1'), 'MUSIC_RUNE;1');
  assert.equal(lb.neuKey('BOUNCY_BOOTS-PERFECT'), 'BOUNCY_BOOTS-PERFECT');
  const n = lb.normalizeLowestBin({ 'ENCHANTED_BOOK-SHARPNESS-6': 900, 'SHARPNESS;6': 1000, BAD: 'x', ZERO: 0 });
  assert.equal(n['SHARPNESS;6'], 900);
  assert.ok(!('BAD' in n) && !('ZERO' in n));
});

test('falls back to the next feed when the first is down', async () => {
  fresh();
  const r = await lb.loadLowestBin({}, { sources: [
    { name: 'moulberry.codes', fetch: async () => { throw new Error('HTTP 525'); } },
    { name: 'lb.tricked.pro', fetch: async () => bigFeed({ 'PET-BEE-LEGENDARY': 5e6 }) },
  ] });
  assert.equal(r.source, 'lb.tricked.pro');
  assert.equal(r.data['BEE;4'], 5e6);
  assert.deepEqual(r.failures, ['moulberry.codes: HTTP 525']);
  assert.equal(lb.lowestBinStatus().source, 'lb.tricked.pro');
});

test('an error page with a 200 status does not count as data', async () => {
  fresh();
  const r = await lb.loadLowestBin({}, { sources: [
    { name: 'a', fetch: async () => ({ raw: '<html>' }) },
    { name: 'b', fetch: async () => bigFeed() },
  ] });
  assert.equal(r.source, 'b');
});

test('all feeds down: uses the saved copy, flagged stale', async () => {
  fresh();
  await lb.loadLowestBin({}, { sources: [{ name: 'good', fetch: async () => bigFeed() }] });
  await new Promise((ok) => setTimeout(ok, 50)); // last-good write is async
  fresh();
  const r = await lb.loadLowestBin({}, { sources: [{ name: 'down', fetch: async () => { throw new Error('HTTP 525'); } }] });
  assert.equal(r.stale, true);
  assert.equal(r.data.ITEM_1, 1001);
  assert.deepEqual(r.failures, ['down: HTTP 525']);
});

test('computes lowest BIN from Hypixel auction pages', async () => {
  const pet = item('PET', { extra: { petInfo: ['string', JSON.stringify({ type: 'BEE', tier: 'EPIC' })] } });
  const book = item('ENCHANTED_BOOK', { extra: { enchantments: ['compound', { ultimate_wise: ['int', 5] }] } });
  const stack = { ...item('ENCHANTED_DIAMOND'), Count: ['byte', 10] };
  const a = (it, bid, bin = true) => ({ bin, starting_bid: bid, item_bytes: inventoryBlob([it]) });
  const pages = [
    { success: true, totalPages: 2, auctions: [a(item('HYPERION'), 600e6), a(pet, 2e6), a(book, 9e5), a(stack, 1000)] },
    { success: true, totalPages: 2, auctions: [a(item('HYPERION'), 590e6), a(item('HYPERION'), 1e6, false)] },
  ];
  const out = await lb.computeFromHypixel({ fetchPage: async (n) => pages[n] });
  assert.equal(out.HYPERION, 590e6);
  assert.equal(out['BEE;3'], 2e6);
  assert.equal(out['ULTIMATE_WISE;5'], 9e5);
  assert.equal(out.ENCHANTED_DIAMOND, 100);
});
