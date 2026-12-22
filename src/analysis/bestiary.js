// Bestiary: family tiers (+1 SkyBlock XP each), milestones (every 10 tiers; +10 SkyBlock XP per 10 milestones),
// and the families closest to their next tier. Families, caps and kill brackets from NEU constants/bestiary.json.
const strip = (s) => String(s || '').replace(/§./g, '');

export function familyTier(kills, thresholds, cap) {
  const steps = [];
  for (const t of thresholds) { steps.push(t); if (t >= cap) break; }
  let tier = 0; while (tier < steps.length && kills >= steps[tier]) tier++;
  return { tier, max: steps.length, next: tier < steps.length ? steps[tier] : null };
}

export function bestiaryReport({ summary, neu }) {
  const bc = neu.constants.bestiary || {};
  const brackets = bc.brackets || {};
  const raw = summary.bestiary || {};
  const kills = raw.kills || raw; // v2 profiles keep kills under bestiary.kills
  const families = []; const islands = [];
  // Some areas (Fishing, Safari) hold sub-areas; treat each sub-area as its own row.
  const areas = [];
  for (const [key, a] of Object.entries(bc)) {
    if (Array.isArray(a?.mobs)) areas.push([key, a]);
    else if (a?.hasSubcategories) for (const [sk, sub] of Object.entries(a)) if (Array.isArray(sub?.mobs)) areas.push([`${key}.${sk}`, { ...sub, name: strip(sub.name) === strip(a.name) ? strip(a.name) : `${strip(a.name)}: ${strip(sub.name)}` }]);
  }
  for (const [key, island] of areas) {
    let tiers = 0; let maxTiers = 0;
    for (const m of island.mobs) {
      const k = (m.mobs || []).reduce((s, id) => s + (Number(kills[id]) || 0), 0);
      const t = familyTier(k, brackets[m.bracket] || [], m.cap || Infinity);
      tiers += t.tier; maxTiers += t.max;
      families.push({ island: strip(island.name), islandKey: key, name: strip(m.name), kills: k, tier: t.tier, max: t.max, need: t.next != null ? t.next - k : null });
    }
    islands.push({ key, name: strip(island.name), tiers, maxTiers });
  }
  const tiers = families.reduce((s, f) => s + f.tier, 0);
  const milestone = Math.floor(tiers / 10);
  const open = families.filter((f) => f.need != null && f.max > 0);
  return {
    tiers, maxTiers: families.reduce((s, f) => s + f.max, 0), milestone, tiersToNextMilestone: 10 - (tiers % 10),
    sbXp: tiers + Math.floor(milestone / 10) * 10, families: families.length, started: families.filter((f) => f.kills > 0).length,
    cheapest: open.filter((f) => f.kills > 0).sort((a, b) => a.need - b.need).slice(0, 15),
    notStarted: open.filter((f) => f.kills === 0).sort((a, b) => a.need - b.need).slice(0, 15),
    notStartedCount: open.filter((f) => f.kills === 0).length,
    islands: islands.filter((i) => i.maxTiers > 0),
  };
}
