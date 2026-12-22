// The "path to level 200" plan: XP gap, daily pace, today's ranked actions, gaps and next upgrade per area.
import { skillLevelXp } from '../data/sbxp.js';

const title = (s) => s.charAt(0) + s.slice(1).toLowerCase();

export function buildPlan({ summary, cfg, breakdown, accessories, minions, collections, gear, museum, slayers, dungeons, maxSouls = 295 }) {
  const targetXp = cfg.targetLevel * 100;
  const gap = Math.max(0, targetXp - summary.sbXp);
  const perDay = gap / cfg.targetDays;
  const budget = (summary.purse || 0) + (summary.bank || 0);

  // Everything you can buy for XP, cheapest coins/XP first.
  const shop = [
    ...accessories.buyAll.map((a) => ({ kind: 'accessory', label: `Buy ${a.name}`, detail: `Accessories · +${a.gain} MP`, xp: a.gain, cost: a.unit, how: a.method, id: a.id })),
    ...accessories.recombs.filter((r) => r.unit).map((r) => ({ kind: 'recomb', label: `Recombobulate ${r.name}`, detail: `Accessories · ${title(r.rarity)} to ${title(r.nextRarity)}, +${r.gain} MP`, xp: r.gain, cost: r.unit, how: 'bazaar', id: 'RECOMBOBULATOR_3000' })),
    ...minions.next.map((m) => ({ kind: 'minion', label: `Craft ${m.name}`, detail: `Minions · ${m.tier > 1 ? `you have tier ${m.tier - 1}` : 'new minion'}`, xp: m.xp, cost: m.cost, how: 'craft', id: m.id })),
  ].filter((x) => x.cost > 0 && x.xp > 0).map((x) => ({ ...x, coinsPerXp: x.cost / x.xp })).sort((a, b) => a.coinsPerXp - b.coinsPerXp);

  let spent = 0; let boughtXp = 0;
  for (const s of shop) { if (spent + s.cost > budget) continue; spent += s.cost; boughtXp += s.xp; if (boughtXp >= gap) break; }

  const skillSteps = breakdown.skills.filter((s) => s.level < s.cap).map((s) => ({
    kind: 'skill', label: `${title(s.skill)} ${s.level} → ${s.level + 1}`, detail: `Skills · ${fmtN(s.xpToNext)} skill XP`, xp: skillLevelXp(s.level + 1), skillXpNeeded: Math.round(s.xpToNext), how: 'grind',
  })).sort((a, b) => a.skillXpNeeded / a.xp - b.skillXpNeeded / b.xp);

  const souls = Math.max(0, maxSouls - summary.fairySouls);
  const collectionSteps = collections.closest.slice(0, 10).map((c) => ({ kind: 'collection', label: `${c.name} collection ${c.tier + 1}`, detail: `Collections · ${fmtN(c.remaining)} to go`, xp: 4, remaining: c.remaining, progress: c.progress, how: 'farm' }));
  const museumFree = (museum?.ownedNotDonated || []).map((m) => ({ kind: 'museum', label: `Donate ${m.name}`, detail: 'Museum · you already own it', xp: m.xp, cost: 0, how: 'free' }));

  // Today's plan: free wins first, then cheap buys, then grind, until ~1.2× the daily target.
  const today = []; let planned = 0;
  const add = (x) => { if (planned >= perDay * 1.2 && today.length >= 6) return; today.push(x); planned += x.xp; };
  museumFree.slice(0, 3).forEach(add);
  shop.filter((s) => s.cost <= Math.max(budget / cfg.targetDays, 1e6)).slice(0, 4).forEach(add);
  skillSteps.slice(0, 2).forEach(add);
  collectionSteps.slice(0, 1).forEach(add);
  if (souls >= 5) add({ kind: 'souls', label: `Collect ${Math.min(souls, 20)} Fairy Souls`, detail: 'Fairy Souls · +10 XP per 5', xp: Math.floor(Math.min(souls, 20) / 5) * 10, how: 'explore' });
  const nextSlayer = (slayers || []).filter((s) => !s.maxed && s.sbXpNext).sort((a, b) => a.options.at(-1)?.bosses - b.options.at(-1)?.bosses)[0];
  if (nextSlayer) add({ kind: 'slayer', label: `${nextSlayer.name} level ${nextSlayer.level + 1}`, detail: `Slayer · ${nextSlayer.options.at(-1)?.bosses} tier ${nextSlayer.options.at(-1)?.tier} bosses`, xp: nextSlayer.sbXpNext, how: 'grind' });

  const gaps = breakdown.categories.map((c) => ({ ...c, left: Math.max(0, c.max - c.earned) })).filter((c) => c.left > 0).sort((a, b) => b.left - a.left).slice(0, 4);

  const nextPerArea = [];
  for (const a of gear) {
    const l = a.ladders.find((x) => x.next.length);
    if (!l) continue;
    const n = l.next[0];
    const bestMethod = n.missing.length === 1 ? (n.missing[0].best?.method || n.missing[0].verdict) : 'mixed';
    nextPerArea.push({ area: a.title, areaKey: a.key, ladder: l.title, label: n.label, cost: n.totalCost, method: bestMethod, locked: n.locked,
      lockText: n.missing.flatMap((p) => p.requirementChecks || []).find((r) => r.met === false)?.text || null });
  }
  if (accessories.buy.length) {
    const cheap = accessories.buy.filter((a) => a.coinsPerMp < 100_000);
    nextPerArea.push({ area: 'Accessories', areaKey: 'accessories', label: `${cheap.length} cheap accessories`, cost: cheap.reduce((s, a) => s + a.unit, 0), method: 'mixed' });
  }

  const milestones = [];
  for (const d of [0, 7, 14, 21, cfg.targetDays]) milestones.push({ day: d, level: Math.min(cfg.targetLevel, Math.floor((summary.sbXp + perDay * d) / 100)) });

  return {
    targetLevel: cfg.targetLevel, targetDays: cfg.targetDays, currentLevel: summary.sbLevel, currentXp: summary.sbXp,
    gapXp: gap, perDay: Math.ceil(perDay), budget, milestones,
    today: { items: today, plannedXp: planned },
    buyable: { spent, xp: boughtXp, cheapest: shop.slice(0, 40), coversGapPct: gap ? Math.min(100, Math.round((boughtXp / gap) * 100)) : 100 },
    grind: { skills: skillSteps.slice(0, 15), collections: collectionSteps, fairySoulsLeft: souls, fairySoulXp: Math.floor(souls / 5) * 10 },
    gaps, nextPerArea,
    tips: tips(summary, breakdown, maxSouls, museum),
  };
}

function fmtN(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n)); }

function tips(s, b, maxSouls, museum) {
  const t = [];
  if (!s.apiFlags.inventory) t.push('Inventory API is off: turn on all API settings in SkyBlock Menu → Settings → API Settings so accessories and gear are visible.');
  if (!s.apiFlags.bank) t.push('Banking API is off, so your bank balance is not in the coin budget.');
  if (museum && !museum.apiOn) t.push('Museum API is off or the museum is empty: turn it on to get museum suggestions.');
  const souls = maxSouls - s.fairySouls;
  if (souls > 20) t.push(`${souls} Fairy Souls left (≈${Math.floor(souls / 5) * 10} XP). Use a waypoint mod and clear them island by island.`);
  const low = b.skills.filter((x) => x.level < 25).map((x) => title(x.skill));
  if (low.length) t.push(`Skills under 25 are the cheapest SkyBlock XP per hour: ${low.join(', ')}.`);
  if (s.dungeons.catacombs.level < 24) t.push('Catacombs 1-39 gives +20 XP per level, and first clears of each floor add more.');
  t.push('Unlock every Travel Scroll (+15 XP each) and upgrade your bank account (+20 to +50 XP each).');
  return t;
}
