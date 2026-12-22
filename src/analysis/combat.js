// Slayer + Dungeons: what the next level costs in bosses / runs and SkyBlock XP.
import { $t } from '../../public/i18n.js';
import { slayerLevelXp, catacombsLevelXp, classLevelXp, floorXp, masterFloorXp } from '../data/sbxp.js';

const NAMES = { zombie: 'Revenant Horror', spider: 'Tarantula Broodfather', wolf: 'Sven Packmaster', enderman: 'Voidgloom Seraph', blaze: 'Inferno Demonlord', vampire: 'Riftstalker Bloodfiend' };
const UNLOCK = { zombie: 'Hub graveyard', spider: "Spider's Den", wolf: 'The Park', enderman: 'The End', blaze: 'Crimson Isle', vampire: 'The Rift' };

export function slayerReport({ summary, neu }) {
  const lv = neu.constants.leveling || {};
  const costs = neu.constants.misc?.slayer_cost || [];
  const tierXp = lv.slayer_boss_xp || [5, 25, 100, 500, 1500];
  const maxTier = lv.slayer_to_highest_tier || {};
  const rows = [];
  for (const key of Object.keys(NAMES)) {
    const s = summary.slayers[key] || { level: 0, xp: 0, xpToNext: (lv.slayer_xp?.[key] || [5])[0], maxed: false, kills: 0 };
    const tXp = key === 'vampire' ? (lv.slayer_boss_xp_type?.vampire || tierXp) : tierXp;
    const top = maxTier[key] || 4;
    const options = [];
    for (let t = Math.max(1, top - 2); t <= top; t++) {
      const xp = tXp[t - 1];
      if (!xp) continue;
      const n = s.maxed ? 0 : Math.ceil(s.xpToNext / xp);
      options.push({ tier: t, bosses: n, coins: key === 'vampire' ? null : n * (costs[t - 1] || 0) });
    }
    rows.push({ key, name: NAMES[key], level: s.level, xp: s.xp, xpToNext: s.xpToNext, maxed: s.maxed,
      sbXpNext: slayerLevelXp[s.level + 1] ?? null, options, where: $t(UNLOCK[key]) });
  }
  return rows;
}

// Catacombs level each floor needs and its base Catacombs XP (Fandom floor pages, checked Dec 22 2026).
const FLOOR_REQ = [0, 1, 3, 5, 9, 14, 19, 24];
const FLOOR_BASE = [50, 80, 160, 400, 2400, 2400, 5000, 30000];
const MASTER_REQ = [0, 24, 26, 28, 30, 32, 34, 36];

export function dungeonReport({ summary, neu = null }) {
  const d = summary.dungeons;
  const floors = [];
  for (let f = 0; f <= 7; f++) floors.push({ id: f === 0 ? 'Entrance' : `F${f}`, done: Boolean(d.floors[f] || d.floors[String(f)]), runs: d.floors[f] || 0, xp: floorXp[f], req: FLOOR_REQ[f], base: FLOOR_BASE[f] });
  for (let f = 1; f <= 7; f++) floors.push({ id: `M${f}`, done: Boolean(d.mmFloors[f] || d.mmFloors[String(f)]), runs: d.mmFloors[f] || 0, xp: masterFloorXp, req: MASTER_REQ[f], base: null });
  const classes = ['healer', 'mage', 'berserk', 'archer', 'tank'].map((k) => [k, d.classes[k] || { level: 0, progress: 0, xpToNext: 50 }]).sort((a, b) => b[1].level - a[1].level).map(([k, v]) => ({ name: k, level: v.level, progress: v.progress, xpToNext: v.xpToNext, selected: d.selectedClass === k }));
  const runs = floors.reduce((a, f) => a + f.runs, 0);
  return {
    runs, avgXp: runs ? Math.round((d.catacombs.xp || 0) / runs) : null, xpTable: neu?.constants.leveling?.catacombs || [],
    catacombs: { ...d.catacombs, sbXpNext: d.catacombs.maxed ? 0 : catacombsLevelXp(d.catacombs.level + 1) },
    classes, classSbXp: classLevelXp, floors,
    missingFirstClears: floors.filter((f) => !f.done),
  };
}
