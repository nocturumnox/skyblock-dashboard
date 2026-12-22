// The whole item list for the Items view: category, buy price, craft price, owned.
import { $t } from '../../public/i18n.js';

const NOT_ITEMS = /_(NPC|MONSTER|BOSS|MINIBOSS|SC|MAYOR|ANIMAL)$/;
const WEAPON = /(SWORD|BOW|WAND|ARROW|DEPLOYABLE)$/; const TOOL = /(TOOL|HOE|PICKAXE|DRILL|AXE|SHOVEL|GAUNTLET|ROD|WATERING CAN|LASSO|NET)$/;

export function categoryOf(it) {
  const t = String(it.type || '').replace(/^DUNGEON /, '').trim(); const id = it.id;
  if (id.startsWith('ATTRIBUTE_SHARD_')) return 'Shards';
  if (/_GENERATOR_\d+$/.test(id)) return 'Minions';
  if (/^PET( |$)/.test(t) && t !== 'PET ITEM' || /^[A-Z_]+;[0-5]$/.test(id) && /^\[Lvl/.test(it.name)) return 'Pets';
  if (/_RUNE;\d+$/.test(id)) return 'Runen';
  if (/;\d+$/.test(id)) return 'Enchants';
  if (/(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(t)) return 'Rüstung';
  if (/(NECKLACE|CLOAK|BELT|GLOVES|BRACELET)$/.test(t)) return 'Ausrüstung';
  if (/(ACCESSORY|HATCESSORY)$/.test(t)) return 'Accessories';
  if (TOOL.test(t)) return 'Werkzeuge';
  if (WEAPON.test(t)) return 'Waffen';
  if (t === 'PET ITEM') return 'Pet-Items';
  if (/REFORGE STONE|POWER STONE/.test(t)) return 'Reforge-Steine';
  if (/GEMSTONE$/.test(t) || /_GEM$/.test(id)) return 'Gemstones';
  if (/COSMETIC|DYE|MEMENTO|PORTAL|RABBIT|CARNIVAL/.test(t) || /_SKIN|_DYE/.test(id)) return 'Kosmetik';
  return 'Sonstiges';
}

export function itemList({ neu, prices, coster, owned = new Set() }) {
  const shard = new Map((neu.constants.attribute_shards?.attributes || []).map((a) => [a.internalName, a]));
  const petNames = neu.constants.pets?.id_to_display_name || {};
  const out = [];
  for (const it of neu.items.values()) {
    if (NOT_ITEMS.test(it.id) || /SEA CREATURE$/.test(it.type || '')) continue;
    const cat = categoryOf(it); const a = shard.get(it.id); const [base, lv] = it.id.split(';');
    const name = (a ? `${a.displayName} Shard (${a.abilityName})` : cat === 'Enchants' ? `${it.name === 'Enchanted Book' ? pretty(base) : it.name} ${lv}`.replace(/ ([IVX]+) \d+$/, ' $1').replace(/ (\d+)$/, (m, n) => (ROMAN[n] ? ` ${ROMAN[n]}` : m))
      : cat === 'Pets' ? petNames[base] || it.name.replace(/^\[Lvl[^\]]*\] */, '') : it.name).replace(/^[^\w"'(\[]+/, '').trim();
    const b = prices.buy(it.id) || (a ? prices.buy(a.bazaarName) : cat === 'Enchants' ? prices.buy(`ENCHANTMENT_${base}_${lv}`) : null);
    const make = it.recipes.length || neu.npcSells.has(it.id) ? coster.cost(it.id).options.filter((o) => o.unit > 0 && !['bazaar', 'ah'].includes(o.method)).sort((x, y) => x.unit - y.unit)[0] : null;
    out.push([it.id, name, it.rarity || '', $t(cat), b ? Math.round(b.unit) : 0, b ? (b.source === 'ah' ? 'ah' : 'bz') : '', make ? Math.round(make.unit) : 0, make ? (make.method === 'npc' ? 'npc' : 'cr') : '', owned.has(it.id) ? 1 : 0]);
  }
  return out.sort((x, y) => x[1].localeCompare(y[1]));
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
const pretty = (s) => s.toLowerCase().split('_').map((w) => w && w[0].toUpperCase() + w.slice(1)).join(' ');
