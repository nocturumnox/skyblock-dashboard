// Coins per hour on the Garden, crop by crop: your fortune with the tool for that crop, the best sell price, and the
// upgrades that raise it. Speed is not in the API, so the page lets you set it and marks the result as an estimate.
// Drops per block and the replant cost follow the farming-weight package (MIT) by Elite Skyblock.
import { $t } from '../../public/i18n.js';
import { itemStat, reforgeIndex, rarityOf } from './skillplan.js';

// id (NEU garden name), name, drops per block, replanting takes one drop, raw item, enchanted, compacted, tool id prefix, Turbo enchant
export const CROPS = [
  ['WHEAT', 'Wheat', 1, false, 'WHEAT', 'ENCHANTED_WHEAT', 'ENCHANTED_HAY_BALE', 'THEORETICAL_HOE_WHEAT', 'TURBO_WHEAT'],
  ['CARROT', 'Carrot', 3, true, 'CARROT_ITEM', 'ENCHANTED_CARROT', 'ENCHANTED_GOLDEN_CARROT', 'THEORETICAL_HOE_CARROT', 'TURBO_CARROT'],
  ['POTATO', 'Potato', 3, true, 'POTATO_ITEM', 'ENCHANTED_POTATO', 'ENCHANTED_BAKED_POTATO', 'THEORETICAL_HOE_POTATO', 'TURBO_POTATO'],
  ['PUMPKIN', 'Pumpkin', 1, false, 'PUMPKIN', 'ENCHANTED_PUMPKIN', 'POLISHED_PUMPKIN', 'PUMPKIN_DICER', 'TURBO_PUMPKIN'],
  ['MELON', 'Melon', 5, false, 'MELON', 'ENCHANTED_MELON', 'ENCHANTED_MELON_BLOCK', 'MELON_DICER', 'TURBO_MELON'],
  ['SUGAR_CANE', 'Sugar Cane', 2, false, 'SUGAR_CANE', 'ENCHANTED_SUGAR', 'ENCHANTED_SUGAR_CANE', 'THEORETICAL_HOE_CANE', 'TURBO_CANE'],
  ['CACTUS', 'Cactus', 2, false, 'CACTUS', 'ENCHANTED_CACTUS_GREEN', 'ENCHANTED_CACTUS', 'CACTUS_KNIFE', 'TURBO_CACTUS'],
  ['COCOA_BEANS', 'Cocoa Beans', 3, true, 'INK_SACK:3', 'ENCHANTED_COCOA', 'ENCHANTED_COOKIE', 'COCO_CHOPPER', 'TURBO_COCO'],
  ['MUSHROOM', 'Mushroom', 1, false, 'RED_MUSHROOM', 'ENCHANTED_RED_MUSHROOM', 'ENCHANTED_HUGE_MUSHROOM_2', 'FUNGI_CUTTER', 'TURBO_MUSHROOMS'],
  ['NETHER_WART', 'Nether Wart', 2.5, true, 'NETHER_STALK', 'ENCHANTED_NETHER_STALK', 'MUTANT_NETHER_STALK', 'THEORETICAL_HOE_WARTS', 'TURBO_WARTS'],
  ['SUNFLOWER', 'Sunflower', 2, true, 'DOUBLE_PLANT', 'ENCHANTED_SUNFLOWER', 'COMPACTED_SUNFLOWER', 'THEORETICAL_HOE_SUNFLOWER', 'TURBO_SUNFLOWER'],
  ['MOONFLOWER', 'Moonflower', 2, true, 'MOONFLOWER', 'ENCHANTED_MOONFLOWER', 'COMPACTED_MOONFLOWER', 'THEORETICAL_HOE_SUNFLOWER', 'TURBO_MOONFLOWER'],
  ['WILD_ROSE', 'Wild Rose', 2, true, 'WILD_ROSE', 'ENCHANTED_WILD_ROSE', 'COMPACTED_WILD_ROSE', 'THEORETICAL_HOE_WILD_ROSE', 'TURBO_ROSE'],
];
const UPGRADE_KEYS = { CARROT: 'CARROT_ITEM', POTATO: 'POTATO_ITEM', SUGAR_CANE: 'SUGAR_CANE', COCOA_BEANS: 'INK_SACK:3', MUSHROOM: 'MUSHROOM_COLLECTION', NETHER_WART: 'NETHER_STALK', SUNFLOWER: 'DOUBLE_PLANT' };
export const BAZAAR_TAX = 0.0125;
const clean = (s) => String(s).replace(/§./g, '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
const round = (n) => Math.round(n * 100) / 100;

/** What one raw item of a crop is worth: sold as it is, enchanted (160) or compacted (25,600). */
export function sellPrices(crop, prices, neu) {
  const [, , , , raw, ench, comp] = crop;
  let npc = null; let bz = null;
  for (const [id, per] of [[raw, 1], [ench, 160], [comp, 25600]]) {
    const name = neu.item(id.replace(':', '-'))?.name || id;
    const n = prices.npcSell(id);
    if (n && (!npc || n / per > npc.unit)) npc = { unit: n / per, as: name };
    const b = prices.bazaar(id)?.instaSell;
    if (b && (!bz || (b * (1 - BAZAAR_TAX)) / per > bz.unit)) bz = { unit: (b * (1 - BAZAAR_TAX)) / per, as: name };
  }
  return { npc, bz };
}

export function coinsReport({ summary, neu, prices, gardenResp = null, garden, skillplan }) {
  const reforges = reforgeIndex(neu);
  const g = gardenResp?.garden;
  const all = Object.values(summary.items).flat().filter((it) => it?.id);
  const milestone = Object.fromEntries((garden?.crops || []).map((c) => [c.crop, c.milestone]));
  const perMilestone = (level) => Number(/Grants ([\d.]+)/.exec(clean((neu.item(`DEDICATION;${level}`)?.lore || []).join(' ')))?.[1]) || 0;

  /** Fortune of one tool for one crop. Items from the toolkit come without lore, so those are added up by hand. */
  function toolFortune(it, crop) {
    const [id, name] = crop;
    let ff = 0; let own = 0; let hasLore = false;
    for (const raw of it.lore || []) {
      const line = clean(raw);
      if (/^[A-Z][A-Za-z ]+: \+/.test(line)) hasLore = true;
      const m = /^([A-Za-z ]+?) Fortune: \+([\d,.]+)/.exec(line);
      if (m && m[1] === 'Farming') ff = Number(m[2].replace(/,/g, ''));
      else if (m && (m[1] === name || m[1] === name.replace(' Beans', ' Bean'))) own = Number(m[2].replace(/,/g, ''));
    }
    if (hasLore) return ff + own;
    const e = it.enchants || {};
    const turbo = crop[8].toLowerCase();
    return itemStat(it, 'FF', neu, reforges) + (neu.item(it.id)?.stats?.[`${name} Fortune`] || 0)
      + 5 * (e[turbo] || 0) + 2 * (e.cultivating || 0) + (e.dedication ? perMilestone(e.dedication) * (milestone[id] || 0) : 0);
  }

  // Everything that counts for every crop: the skill page's Farming Fortune without its tool, plus what only the Garden gives.
  const plots = Math.min(72, 3 * (g?.unlocked_plots_ids?.length || 0));
  const perk = 4 * (summary.farmingPerk || 0);
  const base = skillplan.stats.FF.now - (skillplan.farmTool?.ff || 0) + plots + perk;
  const parts = [...skillplan.stats.FF.parts.filter(([label]) => label !== skillplan.farmTool?.label), ...(plots ? [[$t`Garden plots`, plots]] : []), ...(perk ? [[$t`Extra Farming Fortune perk`, perk]] : [])];

  // Upgrades for armor, equipment, pet and attributes come from the skill page, where they are already priced.
  const shared = skillplan.rows.filter((r) => r.stat === 'FF' && !/farm-tool|dummies/.test(`${r.grp} ${r.u}`) && !/^gear-(THEORETICAL_HOE|.*DICER|CACTUS_KNIFE|COCO_CHOPPER|FUNGI_CUTTER)/.test(r.u))
    .map((r) => ({ n: r.n, f: r.g, c: r.c, k: r.k, way: r.craft ? 'cr' : r.ah ? 'ah' : 'bz', shared: true }));

  const copper = neu.constants.garden?.crop_upgrades || [];
  const book = (id, level) => {
    const b = prices.buy(`ENCHANTMENT_${id}_${level}`) || prices.buy(`${id};${level}`);
    return b ? { c: Math.round(b.unit), way: b.source === 'ah' ? 'ah' : 'bz' } : null;
  };

  const crops = CROPS.map((crop) => {
    const [id, name, drops, replant, , , , prefix] = crop;
    const tools = all.filter((it) => it.id.startsWith(prefix)).map((it) => ({ it, ff: toolFortune(it, crop) })).sort((a, b) => b.ff - a.ff);
    const tool = tools[0] || null;
    const level = g?.crop_upgrade_levels?.[UPGRADE_KEYS[id] || id] || 0;
    const fortune = base + (tool?.ff || 0) + 5 * level;
    const ups = [];
    const add = (n, f, price, extra = {}) => { if (f > 0 && price) ups.push({ n, f: round(f), ...price, ...extra }); };
    if (tool) {
      const e = tool.it.enchants || {};
      const turbo = crop[8].toLowerCase();
      if ((e.harvesting || 0) < 6) add('Harvesting VI', 12.5 * (6 - (e.harvesting || 0)), book('HARVESTING', 6));
      if ((e[turbo] || 0) < 5) add(`Turbo-${name} V`, 5 * (5 - (e[turbo] || 0)), book(crop[8], 5));
      if ((e.dedication || 0) < 4) add('Dedication IV', (perMilestone(4) - (e.dedication ? perMilestone(e.dedication) : 0)) * (milestone[id] || 0), book('DEDICATION', 4));
      if (!e.cultivating) add('Cultivating I', 2, book('CULTIVATING', 1));
      const n = 5 - (tool.it.dummies || 0); const ffd = prices.buy('FARMING_FOR_DUMMIES');
      if (n > 0 && ffd) add(`Farming for Dummies ×${n}`, n, { c: Math.round(n * ffd.unit), way: 'bz' });
    }
    if (g && level < copper.length) add(`Crop Upgrade ${level + 1}`, 5, { c: 0, way: 'copper' }, { copper: copper[level] });
    const price = sellPrices(crop, prices, neu);
    return { id, name, drops, replant, fortune: round(fortune), tool: tool ? { name: neu.item(tool.it.id)?.name || tool.it.name || tool.it.id, ff: round(tool.ff), rarity: rarityOf(tool.it, neu) } : null,
      upgradeLevel: level, price, ups };
  }).filter((c) => c.price.npc || c.price.bz);

  return { crops, base: round(base), parts, shared, garden: Boolean(g), inventory: Boolean(summary.apiFlags.inventory) };
}
