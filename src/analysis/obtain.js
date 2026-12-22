// "Where do I get it and should I buy or craft it?"
// Cheapest of: Bazaar insta-buy, AH lowest BIN, NPC shop, crafting/forging from (recursively) cheapest inputs.

const MAX_DEPTH = 4;

export function makeCoster(neu, prices, owned = new Set()) {
  const memo = new Map();

  function npcOptions(id) {
    return (neu.npcSells.get(id) || []).map((s) => ({ ...s, costs: s.cost }));
  }

  function cost(id, depth = 0, stack = new Set()) {
    const key = `${id}@${depth}`;
    if (memo.has(key)) return memo.get(key);
    if (id === 'SKYBLOCK_COIN') return { id, unit: 1, method: 'coins' };
    const options = [];
    const buy = prices.buy(id);
    if (buy) options.push({ method: buy.source, unit: buy.unit, orderUnit: buy.orderUnit || null });

    for (const s of npcOptions(id)) {
      let total = 0; let ok = true; const parts = [];
      for (const c of s.costs) {
        if (c.id === 'SKYBLOCK_COIN') { total += c.count; parts.push({ id: 'SKYBLOCK_COIN', count: c.count, unit: 1 }); continue; }
        const sub = depth < MAX_DEPTH && !stack.has(c.id) ? cost(c.id, depth + 1, new Set([...stack, id])) : null;
        if (!sub || sub.unit == null) { ok = false; parts.push({ id: c.id, count: c.count, unit: null }); continue; }
        total += sub.unit * c.count; parts.push({ id: c.id, count: c.count, unit: sub.unit, method: sub.method });
      }
      options.push({ method: 'npc', npc: s.npcName, island: s.island, unit: ok ? total / (s.count || 1) : null, parts, complete: ok });
    }

    const it = neu.item(id);
    if (it && depth < MAX_DEPTH && !stack.has(id)) {
      for (const r of it.recipes) {
        if (!['crafting', 'forge', 'trade'].includes(r.type) || !r.inputs.length) continue;
        if (r.type === 'trade' && neu.npcSells.has(id)) continue; // old villager trades; the NPC shop data is current
        let total = 0; let ok = true; const parts = [];
        for (const inp of r.inputs) {
          if (inp.id === id) { ok = false; break; }
          // Upgrade recipes (e.g. Rod of Legends → Rod of the Sea): an ingredient you already own costs nothing.
          if (depth === 0 && owned.has(inp.id)) { parts.push({ id: inp.id, count: inp.count, unit: 0, method: 'owned' }); continue; }
          const sub = cost(inp.id, depth + 1, new Set([...stack, id]));
          if (!sub || sub.unit == null) { ok = false; parts.push({ id: inp.id, count: inp.count, unit: null }); continue; }
          total += sub.unit * inp.count;
          parts.push({ id: inp.id, count: inp.count, unit: sub.unit, method: sub.method });
        }
        options.push({ method: r.type === 'forge' ? 'forge' : r.type === 'trade' ? 'trade' : 'craft',
          unit: ok ? total / (r.count || 1) : null, parts, duration: r.duration || 0, complete: ok });
      }
    }

    const priced = options.filter((o) => o.unit != null && o.unit > 0);
    priced.sort((a, b) => a.unit - b.unit);
    const best = priced[0] || null;
    const res = { id, unit: best ? best.unit : null, method: best ? best.method : null, options };
    memo.set(key, res);
    return res;
  }

  return { cost, reset: () => memo.clear() };
}

/** Full "how to get it" card for the UI. */
export function obtainInfo(id, neu, prices, coster, opts = {}) {
  const it = neu.item(id);
  const c = coster.cost(id);
  const buy = c.options.find((o) => o.method === 'bazaar' || o.method === 'ah');
  const craft = c.options.filter((o) => ['craft', 'forge', 'trade'].includes(o.method)).sort((a, b) => (a.unit ?? Infinity) - (b.unit ?? Infinity))[0];
  const npc = c.options.filter((o) => o.method === 'npc').sort((a, b) => (a.unit ?? Infinity) - (b.unit ?? Infinity))[0];
  const drops = (neu.drops.get(id) || []).slice(0, 6);

  let verdict;
  if (!c.method) verdict = drops.length ? 'farm' : 'unknown';
  else if (c.method === 'bazaar' || c.method === 'ah') {
    verdict = 'buy';
    if (craft?.unit && craft.unit < c.unit * 1.02) verdict = 'either';
  } else verdict = c.method;

  const savings = buy?.unit && craft?.unit ? buy.unit - craft.unit : null;
  return {
    id,
    name: it?.name || neu.name(id),
    rarity: it?.rarity || null,
    type: it?.type || null,
    wiki: it?.wiki || null,
    requirements: [...(it?.requirements || []), ...(it?.crafttext ? [it.crafttext] : [])],
    stats: it?.stats || {},
    best: c.method ? { method: c.method, unit: c.unit } : null,
    verdict,
    buy: buy ? { source: buy.method, unit: buy.unit, buyOrder: buy.orderUnit } : null,
    craft: craft ? { method: craft.method, unit: craft.unit, complete: craft.complete, duration: craft.duration,
      parts: craft.parts.map((p) => ({ ...p, name: neu.name(p.id) })) } : null,
    npc: npc ? { npc: npc.npc, island: npc.island, unit: npc.unit, parts: npc.parts.map((p) => ({ ...p, name: neu.name(p.id) })) } : null,
    drops: drops.map((d) => ({ mob: d.mob, chance: d.chance, where: d.extra.filter((x) => !/Requirements/.test(x)).slice(0, 4) })),
    savings,
    owned: opts.owned ? opts.owned.has(id) : undefined,
  };
}
