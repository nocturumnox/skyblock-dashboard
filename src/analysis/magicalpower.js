// Magical Power optimizer: best Accessory Power for a goal, and the cheapest MP to buy next with the stat each buy adds.
// Power stats and the multiplier formula are from the Fandom wiki (Accessory Powers, Power Stones, Magical Power pages).
import fs from 'node:fs';
import { $t } from '../../public/i18n.js';

const POWERS = JSON.parse(fs.readFileSync(new URL('../data/powers.json', import.meta.url), 'utf8'));

/** Stat multiplier for a Magical Power value: 29.97 × ln(0.0019 × MP + 1)^1.2 */
export const mpMultiplier = (mp) => (mp > 0 ? 29.97 * Math.log(0.0019 * mp + 1) ** 1.2 : 0);

// What each goal values. Keys are the wiki's stat short names.
export const GOALS = {
  mana: { label: 'Mana', stat: 'Intelligence', weights: { int: 1 } },
  damage: { label: 'Damage', stat: 'Strength + Crit Damage', weights: { str: 1, cd: 1 } },
  crit: { label: 'Crit damage', stat: 'Crit Damage', weights: { cd: 1 } },
  tank: { label: 'Tank', stat: 'Health + Defense', weights: { hp: 1, def: 1 } },
};

const score = (stats, w) => Object.entries(w).reduce((s, [k, x]) => s + (stats[k] || 0) * x, 0);
/** Goal value of a power at an MP value: multiplied base stats plus the flat unique bonus. */
export const powerValue = (p, goal, mp) => score(p.base, GOALS[goal].weights) * mpMultiplier(mp) + score(p.unique, GOALS[goal].weights);

function findItemByName(neu, name) {
  for (const it of neu.items.values()) if (it.name === name) return it;
  return null;
}

export function magicalPowerReport({ summary, accessories, neu, coster, budget = null }) {
  const mp = summary.magicalPower || 0;
  const bag = summary.accessoryBag || {};
  const unlocked = new Set((bag.unlocked_powers || []).map((x) => String(x).toLowerCase()));
  const selected = bag.selected_power ? String(bag.selected_power).toLowerCase() : null;
  const combat = summary.skills?.COMBAT?.level ?? 0;

  // Buy plan: accessories in coins-per-MP order until the budget runs out.
  const money = budget ?? Math.max(0, (summary.purse || 0) + (summary.bank || 0));
  const rows = []; let spent = 0; let added = 0;
  for (const a of accessories.buyAll || []) {
    if (spent + a.unit > money) continue;
    spent += a.unit; added += a.gain;
    rows.push({ id: a.id, name: a.name, rarity: a.rarity, method: a.method, gain: a.gain, unit: a.unit, coinsPerMp: a.coinsPerMp, replaces: a.replaces, mpAfter: mp + added });
    if (rows.length >= 25) break;
  }
  const mpAfter = mp + added;

  const powers = POWERS.map((p) => {
    const key = p.name.toLowerCase();
    const free = p.kind !== 'stone';
    const have = free ? combat >= p.combat : unlocked.has(key);
    let stone = null;
    if (!free) {
      const it = findItemByName(neu, p.stone);
      const c = it ? coster.cost(it.id) : null;
      stone = { name: p.stone, id: it?.id || null, unit: c?.unit ?? null, method: c?.method || null };
    }
    return { ...p, key, have, selected: key === selected, needsCombat: combat < p.combat, stone };
  });

  const goals = {};
  for (const g of Object.keys(GOALS)) {
    const ranked = powers.map((p) => ({ name: p.name, key: p.key, have: p.have, selected: p.selected, stone: p.stone, combat: p.combat, needsCombat: p.needsCombat,
      now: Math.round(powerValue(p, g, mp)), after: Math.round(powerValue(p, g, mpAfter)) }))
      .sort((a, b) => b.after - a.after);
    const best = ranked[0];
    const bestOwned = ranked.find((p) => p.have) || null;
    const current = ranked.find((p) => p.selected) || null;
    // Stat each buy adds with the best power you can use now (or the best overall if you own none).
    const use = powers.find((p) => p.key === (bestOwned || best).key);
    let prev = mp;
    const gains = rows.map((r) => { const v = powerValue(use, g, r.mpAfter) - powerValue(use, g, prev); prev = r.mpAfter; return Math.round(v * 10) / 10; });
    goals[g] = { ...GOALS[g], label: $t(GOALS[g].label), best, bestOwned, current, top: ranked.slice(0, 5), gains, usedPower: use.name };
  }

  return {
    magicalPower: mp, multiplier: mpMultiplier(mp), mpAfter, multiplierAfter: mpMultiplier(mpAfter),
    tuningPoints: Math.floor(mp / 10), tuningPointsAfter: Math.floor(mpAfter / 10),
    selectedPower: selected, combatLevel: combat, budget: money, spent, added, rows, goals,
  };
}
