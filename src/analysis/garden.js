// Garden: level, crop milestones, plots, visitors and Composter upgrades.
// Tables come from NEU constants/garden.json. SkyBlock XP rules (Fandom "SkyBlock Levels/Tasks"):
// +10 per Garden level, +1 per crop milestone, +5 per plot, +1 per crop upgrade, +3 per unique-visitor milestone.
import { $t } from '../../public/i18n.js';

const CROP_KEYS = {
  WHEAT: ['WHEAT'], CARROT: ['CARROT_ITEM'], POTATO: ['POTATO_ITEM'], MELON: ['MELON', 'MELON_SLICE'], PUMPKIN: ['PUMPKIN'],
  SUGAR_CANE: ['SUGAR_CANE'], COCOA_BEANS: ['INK_SACK:3', 'COCOA_BEANS'], CACTUS: ['CACTUS'], MUSHROOM: ['MUSHROOM_COLLECTION'],
  NETHER_WART: ['NETHER_STALK', 'NETHER_WART'], MOONFLOWER: ['MOONFLOWER'], SUNFLOWER: ['DOUBLE_PLANT', 'SUNFLOWER'], WILD_ROSE: ['WILD_ROSE'],
};
export const COMPOSTER_ORDER = ['speed', 'multi_drop', 'cost_reduction', 'organic_matter_cap', 'fuel_cap'];
const COMPOSTER_NAMES = { speed: 'Composter Speed', multi_drop: 'Multi Drop', cost_reduction: 'Cost Reduction', organic_matter_cap: 'Organic Matter Cap', fuel_cap: 'Fuel Cap' };
const COMPOSTER_GIVES = { speed: '+20% speed', multi_drop: '+3% extra Compost', cost_reduction: '−1% matter and fuel', organic_matter_cap: '+30,000 matter', fuel_cap: '+30,000 fuel' };
const PLOT_TOTAL = 24;
const words = (s) => String(s).toLowerCase().split(/[_\s]+/).map((w) => w && w[0].toUpperCase() + w.slice(1)).join(' ');

function levelFrom(xp, perLevel) {
  // perLevel[0] is level 1 (0 XP); each next entry is the XP to the next level.
  let level = 0; let rest = xp;
  while (level < perLevel.length && rest >= perLevel[level]) { rest -= perLevel[level]; level++; }
  const next = perLevel[level];
  return { level, max: perLevel.length, progress: next ? rest / next : 1, xpToNext: next ? next - rest : 0 };
}

export function gardenReport({ gardenResp, summary, neu, coster }) {
  const g = gardenResp?.garden;
  if (!g) return { available: false };
  const gc = neu.constants.garden || {};
  const level = levelFrom(g.garden_experience || 0, gc.garden_exp || []);

  const res = g.resources_collected || {};
  const crops = Object.entries(gc.crop_milestones || {}).map(([crop, steps]) => {
    const keys = CROP_KEYS[crop] || [crop];
    const have = keys.reduce((s, k) => s + (res[k] || 0), 0);
    const m = levelFrom(have, steps);
    return { crop, name: words(crop), collected: have, milestone: m.level, max: steps.length, progress: m.progress, toNext: m.xpToNext };
  });
  const milestones = crops.reduce((s, c) => s + c.milestone, 0);

  const plots = g.unlocked_plots_ids || [];
  const byTier = {};
  for (const p of plots) { const t = p.split('_')[0]; byTier[t] = (byTier[t] || 0) + 1; }
  let nextPlot = null;
  for (const t of ['beginner', 'intermediate', 'advanced', 'expert']) {
    const costs = gc.plot_costs?.[t] || [];
    if ((byTier[t] || 0) < costs.length) {
      const c = costs[byTier[t] || 0];
      const p = coster.cost(c.item);
      nextPlot = { tier: t, item: c.item, amount: c.amount, unit: p?.unit ? p.unit * c.amount : null };
      break;
    }
  }

  const cd = g.commission_data || {};
  const visitors = Object.entries(g.active_commissions || {}).map(([npc, v]) => {
    const wants = (v.requirement || []).map((r) => {
      const id = r.original_item || r.item;
      const n = r.original_amount || r.amount || 1;
      const c = coster.cost(id);
      return { id, name: neu.item(id)?.name || words(id), count: n, unit: c?.unit ?? null };
    });
    const cost = wants.every((w) => w.unit != null) ? wants.reduce((s, w) => s + w.unit * w.count, 0) : null;
    const isNew = !(cd.completed || {})[npc];
    return { npc, name: words(npc), rarity: gc.visitors?.[npc] || null, wants, cost, isNew,
      advice: cost == null ? 'check' : cost > 150_000 && !isNew ? 'refuse' : 'accept' };
  });

  const up = g.composter_data?.upgrades || {};
  const composter = COMPOSTER_ORDER.map((k) => {
    const tier = up[k] || 0;
    const table = gc.composter_upgrades?.[k] || {};
    const max = Object.keys(table).length || 25;
    const next = table[String(tier + 1)] || null;
    let unit = null;
    if (next) {
      const parts = Object.entries(next.items || {}).map(([id, n]) => { const c = coster.cost(id.toUpperCase()); return c?.unit ? c.unit * n : null; });
      unit = parts.every((x) => x != null) ? parts.reduce((a, b) => a + b, 0) : null;
    }
    return { key: k, name: COMPOSTER_NAMES[k], tier, max, gives: $t(COMPOSTER_GIVES[k]),
      next: next ? { copper: next.copper, items: Object.entries(next.items || {}).map(([id, n]) => ({ id: id.toUpperCase(), name: neu.item(id.toUpperCase())?.name || words(id), count: n })), unit } : null };
  });
  const firstOpen = composter.find((c) => c.next);

  const cropUpgrades = Object.values(g.crop_upgrade_levels || {}).reduce((a, b) => a + b, 0);
  const sbXp = Math.max(0, level.level - 1) * 10 + milestones + plots.length * 5 + cropUpgrades;

  return {
    available: true, level: level.level, maxLevel: level.max, levelProgress: level.progress, xpToNextLevel: level.xpToNext,
    copper: summary.gardenPlayer?.copper ?? null, compost: g.composter_data?.compost_items ?? null,
    crops: crops.sort((a, b) => b.progress - a.progress), milestones, plots: plots.length, plotTotal: PLOT_TOTAL, nextPlot,
    uniqueVisitors: cd.unique_npcs_served || 0, visitsDone: cd.total_completed || 0, visitors,
    composter, composterNext: firstOpen?.key || null, cropUpgrades, sbXp,
  };
}
