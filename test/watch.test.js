import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, evaluate, inQuiet, addPoint, priceOf, keyOf, DEFAULT_SETTINGS, MAX_WATCHES, HOUR } from '../src/watch/store.js';
import { check } from '../src/watch/watcher.js';
import { hitMessage } from '../src/watch/messages.js';
import { setLang } from '../public/i18n.js';

const T = new Date(2026, 11, 23, 14, 0).getTime();
const item = (over = {}) => ({ parts: [['X', 1]], name: 'Thing', cmd: '/bz Thing', q: 1, ah: false, wish: 100, on: true, ...over });
const watch = (items, settings = {}) => ({ paused: false, settings: { ...DEFAULT_SETTINGS, quiet: false, ...settings }, items });
const run = (w, state, price, now) => evaluate({ watch: w, state, prices: { X: price }, now });
const fresh = () => ({ items: {}, missed: {} });

test('a hit is reported once, again only after the price was above the wish price', () => {
  const w = watch({ X: item() });
  let r = run(w, fresh(), 120, T); assert.equal(r.hits.length, 0);
  r = run(w, r.state, 99, T + HOUR); assert.equal(r.hits.length, 1);
  r = run(w, r.state, 90, T + 2 * HOUR); assert.equal(r.hits.length, 0);
  r = run(w, r.state, 130, T + 3 * HOUR); r = run(w, r.state, 100, T + 4 * HOUR); assert.equal(r.hits.length, 1);
});
test('a price dancing around the wish price does not report again within half an hour', () => {
  const w = watch({ X: item() });
  let r = run(w, fresh(), 99, T); r = run(w, r.state, 101, T + 5 * 60_000); r = run(w, r.state, 99, T + 10 * 60_000); assert.equal(r.hits.length, 0);
  r = run(w, r.state, 99, T + 40 * 60_000); assert.equal(r.hits.length, 1);
});
test('a new wish price reports right away; hourly repeats', () => {
  let w = watch({ X: item() }); let r = run(w, fresh(), 99, T);
  w = watch({ X: item({ wish: 99.5 }) }); r = run(w, r.state, 99, T + 60_000); assert.equal(r.hits.length, 1);
  w = watch({ X: item() }, { repeat: 'hourly' }); r = run(w, fresh(), 99, T); r = run(w, r.state, 99, T + 30 * 60_000); assert.equal(r.hits.length, 0);
  r = run(w, r.state, 99, T + HOUR); assert.equal(r.hits.length, 1);
});
test('quiet hours and snooze collect hits, afterwards they are reported together', () => {
  const night = new Date(2026, 11, 23, 23, 30).getTime(); const morning = new Date(2026, 11, 24, 8, 5).getTime();
  const w = watch({ X: item() }, { quiet: true });
  let r = run(w, fresh(), 90, night); assert.equal(r.hits.length, 0);
  assert.equal(run(w, r.state, 95, morning).hits.length, 1); // still cheap
  const gone = run(w, r.state, 150, morning); assert.equal(gone.hits.length, 0); assert.equal(gone.gone[0].price, 90);
  r = run(watch({ X: item() }), { ...fresh(), snoozeUntil: T + HOUR }, 90, T); assert.equal(r.hits.length, 0);
});
test('no price means nothing happens to what was reported', () => {
  const w = watch({ X: item() }); let r = run(w, fresh(), 99, T);
  r = evaluate({ watch: w, state: r.state, prices: {}, now: T + HOUR }); r = run(w, r.state, 99, T + 2 * HOUR); assert.equal(r.hits.length, 0);
});
test('quiet time over midnight', () => {
  const s = { quiet: true, from: '23:00', to: '08:00' };
  assert.ok(inQuiet(s, new Date(2026, 0, 1, 23, 0))); assert.ok(inQuiet(s, new Date(2026, 0, 1, 7, 59))); assert.ok(!inQuiet(s, new Date(2026, 0, 1, 8, 0))); assert.ok(!inQuiet({ ...s, quiet: false }, new Date(2026, 0, 1, 2, 0)));
});
test('history keeps one point per half hour for a week', () => {
  let h = addPoint([], 10, T); h = addPoint(h, 8, T + 60_000); h = addPoint(h, 9, T + 120_000);
  assert.deepEqual(h, [[T, 9, 8]]); h = addPoint(h, 7, T + 8 * 24 * HOUR); assert.equal(h.length, 1);
});
test('changes from the planner are checked, at most 10 items watched', () => {
  let w = watch({});
  for (let i = 0; i < MAX_WATCHES; i++) w = change(w, { set: { parts: [[`ITEM_${i}`, 1]], name: 'x', wish: 5, on: true } });
  assert.throws(() => change(w, { set: { parts: [['ONE_MORE', 1]], wish: 5, on: true } }), /10/);
  assert.throws(() => change(w, { set: { parts: [['bad id', 1]], wish: 5 } }));
  assert.throws(() => change(w, { set: { parts: [['X', 1]], wish: -1 } }));
  assert.throws(() => change(w, { settings: { from: '25:00' } }));
  assert.equal(change(w, { settings: { interval: '15' } }).settings.interval, 15);
  assert.equal(Object.keys(change(w, { remove: ['ITEM_0'] }).items).length, MAX_WATCHES - 1);
  assert.equal(keyOf([['A', 1], ['B', 3]]), 'A+B*3');
});
test('set price adds up all pieces, missing offer means no price', () => {
  const book = { buy: (id) => (id === 'A' ? { source: 'bazaar', unit: 10, orderUnit: 7 } : id === 'B' ? { source: 'ah', unit: 5 } : null) };
  assert.equal(priceOf(item({ parts: [['A', 2], ['B', 1]] }), book), 25);
  assert.equal(priceOf(item({ parts: [['A', 1]] }), book, 'order'), 7);
  assert.equal(priceOf(item({ parts: [['C', 1]] }), book), null);
});
test('one round: hit, and a source that is down for an hour is told once', async () => {
  const w = watch({ X: item(), Y: item({ parts: [['Y', 1]], ah: true }) });
  const src = { bazaar: async () => ({ products: { X: { quick_status: { buyPrice: 90, sellPrice: 80 }, buy_summary: [{ pricePerUnit: 90 }], sell_summary: [] } }, }), auctions: async () => { throw new Error('down'); } };
  let r = await check({ watch: w, state: fresh(), cfg: {}, now: T, src });
  assert.equal(r.hits.length, 1); assert.equal(r.messages.length, 1);
  let s = r.state; let told = 0;
  for (let t = 5; t <= 90; t += 5) { r = await check({ watch: w, state: s, cfg: {}, now: T + t * 60_000, src }); s = r.state; told += r.messages.length; }
  assert.equal(told, 1);
});
test('message for one and for several hits', () => {
  setLang('de');
  const one = hitMessage([{ name: 'Thing', cmd: '/bz Thing', price: 900_000, wish: 1_000_000, q: 3, ah: false }]);
  assert.equal(one.title, 'Thing für 900 Tsd'); assert.equal(one.command, '/bz Thing'); assert.equal(one.actions[0][0], 'copy');
  assert.equal(hitMessage([{ name: 'a', price: 1, wish: 2 }, { name: 'b', price: 1, wish: 2 }]).title, '2 Wunschpreise erreicht');
  setLang('en');
});
