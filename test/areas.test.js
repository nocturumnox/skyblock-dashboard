import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { evalLisp } from '../src/lib/lisp.js';
import { nextCost } from '../src/analysis/trees.js';

test('lisp: arithmetic of the perk layout', () => {
  assert.equal(evalLisp('(* 2 (+ level 1))', { level: 4 }), 10);
});
test('perk cost: the first level is paid with a token, a maxed perk costs nothing', () => {
  const p = { maxLevel: 5, cost: '(* 100 (+ level 1))' };
  assert.equal(nextCost('x', p, 0), null); assert.equal(nextCost('x', p, 2), 300); assert.equal(nextCost('x', p, 5), null);
});

const dir = process.env.SBD_NEU_DIR;
test('demo profile: trees, shards and items add up', { skip: !dir || !existsSync(dir) }, async () => {
  const { loadNeu } = await import('../src/sources/neu.js'); const { analyze } = await import('../src/analysis/index.js'); const { itemList } = await import('../src/analysis/items.js');
  const { buildPriceBook } = await import('../src/sources/prices.js'); const { makeCoster } = await import('../src/analysis/obtain.js'); const demo = await import('../src/demo/demo-data.js');
  const neu = await loadNeu(dir); const prices = buildPriceBook({ bazaar: demo.demoBazaar(), lowestBin: demo.DEMO_LOWEST_BIN, itemsResource: null });
  const d = analyze({ profilesResp: demo.demoProfiles(), museumResp: demo.demoMuseum(), gardenResp: demo.demoGarden(), electionResp: demo.demoElection(), uuid: demo.DEMO_UUID, name: 'Demo', neu, prices, cfg: { targetLevel: 200, targetDays: 30 } });
  d.items = itemList({ neu, prices, coster: makeCoster(neu, prices) });
  for (const t of d.trees) {
    for (const m of t.money) assert.ok(t.steps.filter((s) => s.currency === m.id).reduce((a, s) => a + s.cost, 0) <= m.have, `${t.id} ${m.id}: suggested levels are affordable`);
    for (const p of t.perks) assert.ok(p.level >= 0 && p.level <= p.max, p.key);
    for (const s of t.steps) assert.ok(s.to > s.from, s.key);
  }
  for (const s of d.shards.list) {
    assert.equal(s.steps.reduce((a, b) => a + b, 0), s.total, s.key); assert.equal(s.left, s.total - s.have, s.key);
    if (!s.left) assert.equal(s.level, s.max, s.key);
  }
  assert.equal(d.shards.left, d.shards.list.reduce((a, s) => a + s.buy, 0)); // what is in the Hunting Box needs no buying
  assert.ok(d.items.length > 5000); assert.equal(new Set(d.items.map((x) => x[0])).size, d.items.length);
  assert.ok(d.items.every((x) => x[1] && x[3]));
});
