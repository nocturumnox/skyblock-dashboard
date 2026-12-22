// Collection milestones closest to the next tier (+4 SkyBlock XP each). Bought items don't count, only gathered.
export function collectionReport({ summary, collectionsResource, limit = 30 }) {
  const out = [];
  const have = summary.collections || {};
  for (const [cat, c] of Object.entries(collectionsResource?.collections || {})) {
    for (const [id, item] of Object.entries(c.items || {})) {
      const amount = have[id] || 0;
      const tiers = item.tiers || [];
      const done = tiers.filter((t) => amount >= t.amountRequired).length;
      const next = tiers[done];
      out.push({ id, name: item.name, category: cat, amount, tier: done, maxTiers: item.maxTiers || tiers.length,
        nextAt: next?.amountRequired ?? null, remaining: next ? next.amountRequired - amount : 0,
        progress: next ? amount / next.amountRequired : 1, unlocks: next?.unlocks?.slice(0, 3) || [] });
    }
  }
  const open = out.filter((o) => o.nextAt != null);
  open.sort((a, b) => b.progress - a.progress);
  return { total: out.length, maxed: out.filter((o) => o.nextAt == null).length, closest: open.slice(0, limit), all: out };
}
