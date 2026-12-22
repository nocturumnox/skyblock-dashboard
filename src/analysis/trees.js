// Heart of the Mountain and Heart of the Forest: tier, currencies, every perk, and what to level next with what you have.
import { $t, $game } from '../../public/i18n.js';
import { evalLisp } from '../lib/lisp.js';
import { levelFromXp } from '../lib/levels.js';
import { HOTF_COST, WEIGHT, PERK_STATS, TIER_SBXP, HOW } from '../data/trees.js';

const strip = (s) => String(s).replace(/§./g, '').replace(/[^\x20-\x7e]/g, '').replace(/ +/g, ' ').trim();
const NAMES = { MITHRIL: 'Mithril Powder', GEMSTONE: 'Gemstone Powder', GLACITE: 'Glacite Powder', FOREST_WHISPERS: 'Forest Whispers', DESERT_WHISPERS: 'Desert Whispers' };

const env = (p, level, tier) => ({ level, level0: level, maxLevel: p.maxLevel, hotm: tier, potm: 1 });
export const perkValue = (p, field, level, tier = 1) => evalLisp(p?.[field], env(p, level, tier));

/** Cost of going from `level` to level + 1. null = free of currency (token perk) or not known. */
export function nextCost(key, p, level) {
  if (level >= p.maxLevel || level < 1) return null; // the first level costs a token, not powder
  const c = evalLisp(p.cost, env(p, level));
  if (typeof c === 'number' && c > 0) return Math.floor(c);
  const x = HOTF_COST[key];
  return x ? Math.floor((level + 2) ** x) : null;
}
export const currencyOf = (p, level) => { const c = evalLisp(p.powder, env(p, level)); return NAMES[c] ? c : 'MITHRIL'; };

export function perkText(p, level, tier) {
  const lines = (p.lore || []).map((l) => (typeof l === 'string' ? l : !l?.onlyIf || evalLisp(l.onlyIf, env(p, level, tier)) ? l?.text || '' : ''));
  const text = lines.map(strip).filter((l) => l && !/^(Pickaxe|Axe) Ability:/.test(l)).join(' ');
  return $game(text.replace(/\{(\w+)\}/g, (m, k) => { const v = perkValue(p, k === 'stats' ? 'stat' : k, level, tier); return v == null ? '?' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : v; }));
}

/** Levels of numeric nodes; perks switched off in the menu are listed in `off`. */
export function readNodes(raw = {}) {
  const levels = {}; const off = new Set();
  for (const [k, v] of Object.entries(raw)) { if (k.startsWith('toggle_')) { if (v === false) off.add(k.slice(7)); } else if (typeof v === 'number') levels[k] = v; }
  return { levels, off };
}

/** Tracked stats that active perks give now: { MF: 26, … }. */
export function perkStats(trees) {
  const out = {};
  for (const t of trees) for (const p of t.perks) if (p.level > 0 && !p.off) for (const [stat, v] of p.stats) out[stat] = { ...(out[stat] || {}), [t.short]: (out[stat]?.[t.short] || 0) + v };
  return out;
}

export function treeReport({ id, short, name, layout, xpTable, xp, nodes, money, tokens }) {
  const L = levelFromXp(xp || 0, xpTable, xpTable.length);
  const tier = Math.max(1, L.level); const maxTier = xpTable.length;
  const { levels, off } = readNodes(nodes);
  const src = layout?.perks || {}; const maxY = Math.max(0, ...Object.values(src).map((p) => p.y));
  const at = new Map(Object.entries(src).map(([k, p]) => [`${p.x},${p.y}`, k]));
  const near = (p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => at.get(`${p.x + dx},${p.y + dy}`)).filter(Boolean);
  const perks = Object.entries(src).map(([key, p]) => {
    const level = Math.min(p.maxLevel, levels[key] || 0); const t = maxY - p.y + 1;
    const cur = currencyOf(p, Math.max(1, level)); let toMax = 0; let known = true;
    for (let l = Math.max(1, level); l < p.maxLevel; l++) { const c = nextCost(key, p, l); if (c == null) { known = false; break; } toMax += c; }
    return { key, name: p.name, x: p.x, y: p.y, tier: t, level, max: p.maxLevel, off: off.has(key), currency: cur, next: nextCost(key, p, level), toMax: known ? toMax : null,
      open: t <= tier, reachable: t <= tier && (level > 0 || p.y === maxY || near(p).some((k) => (levels[k] || 0) > 0)), weight: WEIGHT[key] || 0.5,
      now: level ? perkText(p, level, tier) : null, text: perkText(p, Math.max(1, level), tier), atMax: p.maxLevel > 1 ? perkText(p, p.maxLevel, tier) : null,
      stats: (PERK_STATS[key] || []).map(([s, f]) => [s, typeof f === 'number' ? f : Number(perkValue(p, f, Math.max(1, level), tier)) || 0]) };
  });

  // Spend what is there: again and again the level with the most importance per currency, as a share of the perk's maximum.
  const left = Object.fromEntries(Object.entries(money).map(([k, v]) => [k, v.have])); const plan = new Map();
  const open = perks.filter((p) => p.level > 0 && p.level < p.max && p.next != null);
  for (;;) {
    let best = null;
    for (const p of open) {
      const lv = plan.get(p.key)?.to ?? p.level; const c = nextCost(p.key, src[p.key], lv);
      if (c == null) continue;
      const cur = currencyOf(src[p.key], lv);
      if (c > (left[cur] || 0)) continue;
      const v = p.weight / p.max / c;
      if (!best || v > best.v) best = { p, c, cur, v, to: lv + 1 };
    }
    if (!best) break;
    left[best.cur] -= best.c; const e = plan.get(best.p.key) || { cost: 0 };
    plan.set(best.p.key, { to: best.to, cost: e.cost + best.c });
  }
  const steps = [...plan].map(([key, e]) => { const p = perks.find((x) => x.key === key); return { key, name: p.name, from: p.level, to: e.to, cost: e.cost, currency: p.currency, text: perkText(src[key], e.to, tier), weight: p.weight,
    stats: (PERK_STATS[key] || []).filter(([, f]) => typeof f === 'string').map(([s, f]) => [s, Math.round((perkValue(src[key], f, e.to, tier) - perkValue(src[key], f, p.level, tier)) * 100) / 100]) }; })
    .sort((a, b) => b.weight - a.weight || a.cost - b.cost);
  const unlock = perks.filter((p) => !p.level && p.reachable).sort((a, b) => b.weight - a.weight || a.tier - b.tier).slice(0, 6);
  const saving = open.filter((p) => !plan.has(p.key)).map((p) => ({ key: p.key, name: p.name, from: p.level, to: p.level + 1, cost: p.next, currency: p.currency, missing: Math.max(0, p.next - (left[p.currency] || 0)), weight: p.weight }))
    .sort((a, b) => b.weight / b.cost - a.weight / a.cost).slice(0, 5);

  return {
    id, short, name, tier, maxTier, xp: xp || 0, progress: L.progress, xpToNext: L.xpToNext, maxed: L.maxed, how: $t(HOW[id]),
    nextSbXp: L.maxed ? 0 : TIER_SBXP[tier] || 0, tokens,
    money: Object.entries(money).map(([k, v]) => ({ id: k, name: NAMES[k], have: v.have, total: v.total })),
    perks, levels: perks.reduce((a, p) => a + p.level, 0), maxLevels: perks.reduce((a, p) => a + p.max, 0), maxedPerks: perks.filter((p) => p.level >= p.max).length,
    steps, unlock, saving,
  };
}

export function treesReport({ summary, neu }) {
  const mc = summary.miningCore || {}; const f = summary.forestTree || {}; const lv = neu.constants.leveling || {};
  const powder = (k) => { const have = mc[`powder_${k}`] || 0; return { have, total: have + (mc[`powder_spent_${k}`] || 0) }; };
  const whispers = (re) => {
    const e = Object.entries(f.whispers || {}).find(([k]) => re.test(k))?.[1]; const total = e?.total || 0;
    // One spend figure per perk preset, all drawing on the same total.
    const spent = Math.max(0, ...Object.entries(e || {}).filter(([k]) => k !== 'total').map(([, v]) => v?.spent || 0));
    return { have: Math.max(0, total - spent), total };
  };
  const spent = f.tokens_spent || 0;
  // Tokens: 1 at tier 1, then 2 per tier (Fandom HotF menu). The mining tree reports its own count on older profiles.
  const tier = Math.max(1, levelFromXp(f.experience || 0, lv.HOTF || [], 99).level);
  return [
    treeReport({ id: 'hotm', short: 'HotM', name: 'Heart of the Mountain', layout: neu.constants.hotmlayout?.hotm, xpTable: lv.HOTM || [], xp: mc.experience, nodes: mc.nodes,
      money: { MITHRIL: powder('mithril'), GEMSTONE: powder('gemstone'), GLACITE: powder('glacite') }, tokens: mc.tokens != null ? Math.max(0, mc.tokens - (mc.tokens_spent || 0)) : null }),
    treeReport({ id: 'hotf', short: 'HotF', name: 'Heart of the Forest', layout: neu.constants.hotflayout?.hotf, xpTable: lv.HOTF || [], xp: f.experience, nodes: f.nodes,
      money: { FOREST_WHISPERS: whispers(/forest/i), DESERT_WHISPERS: whispers(/desert/i) }, tokens: f.experience != null ? Math.max(0, 1 + 2 * (tier - 1) - spent) : null }),
  ];
}
