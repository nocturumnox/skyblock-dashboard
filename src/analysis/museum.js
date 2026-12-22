// Museum: donated vs missing items, cheapest museum XP first, and items you own but never donated.
import { $t } from '../../public/i18n.js';
export function museumReport({ museumResp, uuid, owned, neu, coster, limit = 50 }) {
  const m = neu.constants.museum || {};
  const member = museumResp?.members?.[uuid];
  const apiOn = Boolean(member);
  const donated = new Set(Object.keys(member?.items || {}));
  for (const s of member?.special || []) { /* special items are not in the cost list */ }
  // Donating a higher tier also counts its children (e.g. Abyssal covers Diver).
  const covered = new Set(donated);
  for (const id of donated) { let c = m.children?.[id]; const seen = new Set(); while (c && !seen.has(c)) { seen.add(c); covered.add(c); c = m.children?.[c]; } }

  const categories = [];
  const missing = [];
  const ownedNotDonated = [];
  let xpDonated = 0;
  for (const [cat, ids] of Object.entries(m.items || {})) {
    let done = 0;
    for (const id of ids) {
      const xp = m.itemToXp?.[id] || 0;
      if (covered.has(id)) { done++; xpDonated += xp; continue; }
      const pieces = m.sets_to_items?.[id] || [id];
      const isSet = Boolean(m.sets_to_items?.[id]);
      const have = pieces.filter((p) => owned.has(p));
      let cost = 0; let priced = true;
      for (const p of pieces) { if (owned.has(p)) continue; const c = coster.cost(p); if (!c.unit) { priced = false; break; } cost += c.unit; }
      const name = isSet ? $t`${prettySet(id)} set` : neu.name(id);
      const row = { id, name, category: cat, xp, stage: m.itemToStage?.[id] || null, isSet, pieces: pieces.length, piecesOwned: have.length,
        cost: priced ? cost : null, coinsPerXp: priced && xp ? cost / xp : null, firstPiece: pieces[0] };
      if (have.length === pieces.length) ownedNotDonated.push(row); else missing.push(row);
    }
    categories.push({ key: cat, donated: done, total: ids.length });
  }
  const buyable = missing.filter((r) => r.cost != null && r.xp > 0).sort((a, b) => a.coinsPerXp - b.coinsPerXp);
  return {
    apiOn,
    donatedCount: categories.filter((c) => c.key !== 'special').reduce((a, c) => a + c.donated, 0),
    xpDonated,
    categories,
    ownedNotDonated: ownedNotDonated.sort((a, b) => b.xp - a.xp).slice(0, limit),
    cheapest: buyable.slice(0, limit),
    unpriced: missing.filter((r) => r.cost == null).sort((a, b) => b.xp - a.xp).slice(0, 25),
  };
}

const prettySet = (id) => id.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
