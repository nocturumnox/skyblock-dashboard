// Heart of the Mountain: tier progress, perks to buy next (from NEU constants/hotmlayout.json), powder and its SkyBlock XP.
// Tier XP and SkyBlock XP numbers from the Fandom wiki ("Heart of the Mountain", "SkyBlock Levels/Tasks").
export const TIER_XP = [3000, 9000, 25000, 60000, 100000, 150000, 210000, 290000, 400000]; // XP from tier n to n+1
export const TIER_SBXP = [35, 45, 60, 75, 90, 110, 130, 180, 210, 240];
const POWDER_XP = { MITHRIL: 2400, GEMSTONE: 2500, GLACITE: 2500 }; // 1 SkyBlock XP per this much, up to 600,000
const POWDER_CAP = 600_000;
// Perks most players want first, used to order the "buy next" list. Others follow by cost.
const PRIORITY = ['mining_fortune', 'mining_speed', 'professional', 'gem_lover', 'fortunate_mineman', 'great_explorer', 'strong_arm',
  'powder_buff', 'speedy_mineman', 'no_stone_unturned', 'steady_hand', 'old_school', 'efficient_miner', 'seasoned_mineman', 'quick_forge',
  'titanium_insanium', 'luck_of_the_cave', 'keep_it_cool', 'metal_head', 'rags_to_riches', 'warm_hearted', 'surveyor', 'eager_adventurer',
  'crystalline', 'gifts_from_the_departed', 'dead_mans_chest', 'vanguard_seeker'];

export function tierFromXp(xp) {
  let tier = 1; let rest = xp || 0;
  while (tier <= TIER_XP.length && rest >= TIER_XP[tier - 1]) { rest -= TIER_XP[tier - 1]; tier++; }
  const need = TIER_XP[tier - 1];
  return { tier, progress: need ? rest / need : 1, xpToNext: need ? need - rest : 0, maxed: !need };
}

/** "(pow (+ level 2) 3.05)" → cost to go from `level` to level+1, as the wiki lists it. */
export function perkCost(expr, level) {
  const m = /\(pow \(\+ level (\d+)\) ([\d.]+)\)/.exec(expr || '');
  if (!m) return null;
  return Math.floor((level + Number(m[1])) ** Number(m[2]));
}

export function hotmReport({ summary, neu, commissionsPerDay = 15 }) {
  const mc = summary.miningCore || {};
  const t = tierFromXp(mc.experience || 0);
  const nodes = mc.nodes || {};
  const layout = neu.constants.hotmlayout?.hotm?.perks || {};
  const powder = {
    MITHRIL: { have: mc.powder_mithril || 0, spent: mc.powder_spent_mithril || 0 },
    GEMSTONE: { have: mc.powder_gemstone || 0, spent: mc.powder_spent_gemstone || 0 },
    GLACITE: { have: mc.powder_glacite || 0, spent: mc.powder_spent_glacite || 0 },
  };
  for (const [k, p] of Object.entries(powder)) {
    p.total = p.have + p.spent;
    p.sbXp = Math.floor(Math.min(p.total, POWDER_CAP) / POWDER_XP[k]);
    p.sbXpMax = Math.floor(POWDER_CAP / POWDER_XP[k]);
  }

  const perks = Object.entries(layout).map(([key, p]) => {
    const tier = 10 - (p.y ?? 9);
    const level = Number(nodes[key] || 0);
    const cost = level < p.maxLevel ? perkCost(p.cost, level) : null;
    const powderType = p.powder || 'MITHRIL';
    return { key, name: p.name, tier, level, max: p.maxLevel, powder: powderType, nextCost: cost, unlocked: tier <= t.tier,
      affordable: cost != null && cost <= (powder[powderType]?.have || 0) };
  });
  const rank = (k) => { const i = PRIORITY.indexOf(k); return i < 0 ? 99 : i; };
  const next = perks.filter((p) => p.max > 1 && p.level < p.max && p.nextCost != null && p.tier <= Math.min(10, t.tier + 1))
    .sort((a, b) => (b.unlocked - a.unlocked) || (b.affordable - a.affordable) || (rank(a.key) - rank(b.key)) || (a.nextCost - b.nextCost))
    .slice(0, 10);

  // Commissions: first 4 a day give +900 extra HotM XP below tier 10; 400 each from tier 3 (100 / 200 at tiers 1 / 2).
  const per = t.tier >= 3 ? 400 : t.tier === 2 ? 200 : 100;
  const perDay = Math.min(4, commissionsPerDay) * (per + 900) + Math.max(0, commissionsPerDay - 4) * per;
  const tokens = Math.max(0, (mc.tokens || 0) - (mc.tokens_spent || 0));

  return {
    tier: t.tier, progress: t.progress, xpToNext: t.xpToNext, maxed: t.maxed, xp: mc.experience || 0,
    tierSbXp: TIER_SBXP, sbXpFromTiers: TIER_SBXP.slice(0, t.tier).reduce((a, b) => a + b, 0), nextTierSbXp: TIER_SBXP[t.tier] || 0,
    daysToNext: t.maxed ? 0 : Math.ceil(t.xpToNext / perDay), commissionsPerDay, tokens,
    powder, perks: perks.filter((p) => p.level > 0), next,
    ability: mc.selected_pickaxe_ability ? String(mc.selected_pickaxe_ability).replace(/_/g, ' ') : null,
  };
}
