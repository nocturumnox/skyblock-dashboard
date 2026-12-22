// Gear ladders per area: what you have, what's next, how to get it.
import fs from 'node:fs';
import { $t } from '../../public/i18n.js';
const ladders = JSON.parse(fs.readFileSync(new URL('../data/ladders.json', import.meta.url), 'utf8'));
import { obtainInfo } from './obtain.js';
import { checkRequirement } from './requirements.js';

function tierIds(t) { return t.set || [t.id]; }

export function gearReport({ summary, owned, neu, prices, coster }) {
  const areas = [];
  for (const [key, area] of Object.entries(ladders)) {
    const skill = summary.skills[area.skill];
    const out = { key, title: $t(area.title), skill: skill ? { name: area.skill, ...skill } : null, ladders: [] };
    for (const l of area.ladders) {
      let bestIdx = -1;
      const tiers = l.tiers.map((t, idx) => {
        const ids = tierIds(t);
        const have = ids.filter((id) => owned.has(id));
        if (have.length) bestIdx = idx;
        return { idx, label: t.label || neu.name(ids[0]), note: t.note ? $t(t.note) : null, ids, ownedPieces: have.length, pieces: ids.length };
      });
      const next = [];
      for (let i = Math.max(0, bestIdx); i < tiers.length && next.length < 2; i++) {
        const t = tiers[i];
        if (i === bestIdx && t.ownedPieces === t.pieces) continue; // complete
        const missing = t.ids.filter((id) => !owned.has(id));
        const pieces = missing.map((id) => {
          const info = obtainInfo(id, neu, prices, coster);
          info.requirementChecks = info.requirements.map((r) => checkRequirement(r, summary));
          return info;
        });
        const total = pieces.reduce((a, p) => a + (p.best?.unit || 0), 0);
        const unpriced = pieces.filter((p) => !p.best).length;
        const locked = pieces.some((p) => p.requirementChecks.some((r) => r.met === false));
        next.push({ ...t, missing: pieces, totalCost: total, unpriced, locked });
      }
      out.ladders.push({ key: l.key, title: $t(l.title), current: bestIdx >= 0 ? tiers[bestIdx] : null, tiers, next });
    }
    if (area.options) {
      out.options = { title: $t(area.options.title), items: area.options.ids.map((id) => ({ ...obtainInfo(id, neu, prices, coster), owned: owned.has(id) })) };
    }
    areas.push(out);
  }
  return areas;
}
