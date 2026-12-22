// Cheapest uncrafted minion tiers per SkyBlock XP.
import { minionTierXp } from '../data/sbxp.js';

export function minionReport({ summary, neu, coster, limit = 40 }) {
  const maxTiers = neu.constants.misc?.minions || {};
  const crafted = new Set(summary.craftedMinions.map((g) => g.replace(/^(.*)_(\d+)$/, '$1_GENERATOR_$2')));
  const rows = [];
  for (const [gen, max] of Object.entries(maxTiers)) {
    const type = gen.replace(/_GENERATOR$/, '');
    for (let t = 1; t <= max; t++) {
      const id = `${gen}_${t}`;
      if (crafted.has(id)) continue;
      if (t > 1 && !crafted.has(`${gen}_${t - 1}`)) break; // need the previous tier first
      const it = neu.item(id);
      const recipe = it?.recipes.find((r) => r.type === 'crafting');
      if (!recipe) break;
      let unit = 0; let ok = true; const parts = [];
      for (const inp of recipe.inputs) {
        if (inp.id.endsWith(`_GENERATOR_${t - 1}`)) continue; // previous tier is consumed but you own it
        const c = coster.cost(inp.id);
        if (!c.unit) { ok = false; parts.push({ id: inp.id, count: inp.count, name: neu.name(inp.id), unit: null }); continue; }
        unit += c.unit * inp.count; parts.push({ id: inp.id, count: inp.count, name: neu.name(inp.id), unit: c.unit, method: c.method });
      }
      const xp = minionTierXp[t] || 0;
      rows.push({ id, type, name: it?.name || id, tier: t, xp, cost: ok ? unit : null, coinsPerXp: ok && xp ? unit / xp : null,
        parts, requirement: it?.crafttext || null });
      break;
    }
  }
  const priced = rows.filter((r) => r.cost != null).sort((a, b) => a.coinsPerXp - b.coinsPerXp);
  return { craftedCount: summary.craftedMinions.length, next: priced.slice(0, limit), unpriced: rows.filter((r) => r.cost == null).slice(0, 20) };
}
