// Every attribute with its shard: level, shards still needed to the next level and to the maximum, and what that costs.
import { $game } from '../../public/i18n.js';

const clean = (s) => String(s).replace(/§./g, '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
const RANK = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];

export function shardReport({ summary, neu, prices }) {
  const c = neu.constants.attribute_shards || {}; const table = c.attribute_levelling || {}; const no = new Set(c.unconsumable_attributes || []);
  const stacks = summary.attributeStacks || {}; const held = new Map((summary.shardsOwned || []).map((s) => [`SHARD_${s.type}`, s.amount_owned || 0]));
  const list = [];
  for (const a of c.attributes || []) {
    const key = /^ATTRIBUTE_SHARD_(.+);1$/.exec(a.internalName || '')?.[1]?.toLowerCase(); const costs = table[a.rarity] || [];
    if (!key || no.has(a.bazaarName) || !costs.length) continue;
    const have = stacks[key] || 0; let level = 0; let used = 0;
    while (level < costs.length && have >= used + costs[level]) used += costs[level++];
    const total = costs.reduce((x, y) => x + y, 0); const box = held.get(a.bazaarName) || 0;
    const toNext = level < costs.length ? used + costs[level] - have : 0; const left = Math.max(0, total - have);
    const p = prices.buy(a.bazaarName); const unit = p?.unit ?? null;
    const lore = clean((neu.item(a.internalName)?.lore || []).join(' ')).split(/ ?You can /)[0].replace(new RegExp(`^${a.abilityName.replace(/[^\w ]/g, '.')} (I|1) `), '');
    list.push({ key, pid: a.bazaarName, name: a.abilityName, shard: a.displayName, code: a.shardId || '', rarity: a.rarity, rank: RANK.indexOf(a.rarity), family: (a.family || []).join(', '), align: a.alignment || '',
      level, max: costs.length, have: Math.min(have, total), total, box, toNext, left, buy: Math.max(0, left - box), unit, order: p?.orderUnit ?? null,
      cNext: unit == null || !left ? null : Math.max(0, toNext - box) * unit, cMax: unit == null || !left ? null : Math.max(0, left - box) * unit, text: $game(lore), steps: costs });
  }
  const open = list.filter((x) => x.left);
  return { list, total: list.length, maxed: list.length - open.length, started: list.filter((x) => x.level).length, levels: list.reduce((a, x) => a + x.level, 0), maxLevels: list.reduce((a, x) => a + x.max, 0),
    left: open.reduce((a, x) => a + x.buy, 0), cost: open.reduce((a, x) => a + (x.cMax || 0), 0), noPrice: open.filter((x) => x.unit == null).length, known: Boolean(summary.attributeStacks) };
}
