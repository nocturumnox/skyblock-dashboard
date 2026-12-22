// Turn SkyCrypt's processed responses (/stats, /combined, /inventory) into the raw Hypixel v2 shapes the rest of
// the analysis reads (profiles response + museum response). SkyCrypt sends items without their SkyBlock id, so
// items are matched to NEU by display name; anything that doesn't match is left out.
import { stripColor } from '../sources/neu.js';

const STAR_RE = /[✪➊➋➌➍➎⚚✦]/g;
const MASTER = { '➊': 1, '➋': 2, '➌': 3, '➍': 4, '➎': 5 };
const clean = (s) => stripColor(s).replace(STAR_RE, '').replace(/\s+/g, ' ').trim().toLowerCase();

// SkyCrypt names minions by TitleCase(id) except for these.
const MINION_NAME_TO_ID = { 'end stone': 'ENDER_STONE', 'cave spider': 'CAVESPIDER', 'raw cod': 'COD', 'raw salmon': 'SALMON' };
const minionId = (name) => MINION_NAME_TO_ID[clean(name).replace(/ minion$/, '')]
  || clean(name).replace(/ minion$/, '').toUpperCase().replace(/[ -]/g, '_');

/** display name → NEU id, built once per NEU load. */
const indexCache = new WeakMap();
export function nameIndex(neu) {
  if (indexCache.has(neu)) return indexCache.get(neu);
  const idx = new Map();
  for (const it of neu.items.values()) {
    if (!it.name || it.id.includes(';') || /_SKIN|_GENERATOR_|^PERSONAL_/.test(it.id)) continue;
    const k = clean(it.name);
    if (!k) continue;
    const prev = idx.get(k);
    // On a name clash keep the shorter id (the base item, not a variant).
    if (!prev || it.id.length < prev.length) idx.set(k, it.id);
  }
  indexCache.set(neu, idx);
  return idx;
}

/** Match a SkyCrypt item name to a NEU id, dropping up to two leading reforge words. */
export function matchName(displayName, idx) {
  const words = clean(displayName).split(' ');
  for (let drop = 0; drop <= Math.min(2, words.length - 1); drop++) {
    const id = idx.get(words.slice(drop).join(' '));
    if (id) return { id, reforge: drop ? words.slice(0, drop).join(' ') : null };
  }
  return null;
}

function countStars(name) {
  const s = String(name || '');
  let n = (s.match(/✪/g) || []).length;
  for (const ch of s) if (MASTER[ch]) n = Math.max(n, 5 + MASTER[ch]);
  return n;
}

/** SkyCrypt StrippedItem → the planner's simplified item (same shape as lib/nbt.js simplifyItem). */
export function convertItem(it, idx) {
  if (!it?.display_name || /^\[Lvl \d+\]/.test(stripColor(it.display_name))) return null;
  const m = matchName(it.display_name, idx);
  if (!m) return null;
  return {
    id: m.id,
    count: it.Count || 1,
    name: stripColor(it.display_name),
    recomb: Boolean(it.recombobulated),
    stars: countStars(it.display_name),
    enchants: {},
    reforge: m.reforge,
    lore: (it.lore || []).map(stripColor),
  };
}

function flatten(items, out = []) {
  for (const it of items || []) {
    if (!it) continue;
    out.push(it);
    if (it.containsItems?.length) flatten(it.containsItems, out);
  }
  return out;
}
const convertAll = (items, idx) => flatten(items).map((x) => convertItem(x, idx)).filter(Boolean);

const TAB = { 'Inventory': 'inventory', 'Ender Chest': 'enderchest', 'Personal Vault': 'vault', 'Talisman Bag': 'accessories',
  'Fishing Bag': 'fishing_bag', 'Quiver': 'quiver', 'Backpack': 'backpacks' };

function isMissingMuseumSlot(it) {
  const tex = String(it.texture_path || '');
  const lore = (it.lore || []).map(stripColor).join(' ');
  return /GRAY_DYE/i.test(tex) || /to add it to your|donate the full set/i.test(lore);
}

/** Museum tab → { items: {id: {}} } like Hypixel's museum member, plus armor sets whose pieces are all there. */
export function museumFromTab(tab, idx, museumConst = {}) {
  const ids = new Set();
  for (const it of flatten(tab?.items)) {
    if (!it?.display_name || it.isInactive || isMissingMuseumSlot(it)) continue;
    const m = matchName(it.display_name, idx);
    if (m) ids.add(m.id);
  }
  for (const [setId, pieces] of Object.entries(museumConst.sets_to_items || {})) {
    if (pieces.length && pieces.every((p) => ids.has(p))) ids.add(setId);
  }
  return Object.fromEntries([...ids].map((id) => [id, { donated_time: 0, items: null }]));
}

/**
 * Build { profilesResp, museumResp } from SkyCrypt data.
 * stats = /api/stats/{uuid}[/{profileId}], combined = /api/combined/..., inventory = /api/inventory/... (array of tabs).
 */
export function fromSkycrypt({ stats, combined, inventory, uuid, neu }) {
  const idx = nameIndex(neu);
  const c = combined || {};
  const skills = stats?.skills?.skills || {};

  const experience = {};
  for (const [k, v] of Object.entries(skills)) if (v && v.xp != null) experience[`SKILL_${k.toUpperCase()}`] = v.xp;
  const farmingCap = skills.farming?.levelCap || 50;
  const tamingCap = skills.taming?.levelCap || 50;

  const slayer_bosses = {};
  for (const [k, v] of Object.entries(c.slayers?.data || {})) {
    const b = { xp: v.level?.xp || 0 };
    for (const [tier, n] of Object.entries(v.kills || {})) if (tier !== 'total') b[`boss_kills_tier_${Number(tier) - 1}`] = n;
    slayer_bosses[k] = b;
  }

  const d = c.dungeons || {};
  const floors = (list, offset) => Object.fromEntries((list || []).map((f, i) => [String(i + offset), f?.stats?.tier_completions || 0]).filter(([, n]) => n));
  const player_classes = Object.fromEntries(Object.entries(d.classes?.classes || {}).map(([k, v]) => [k, { experience: v.xp || 0 }]));

  const collection = {}; const unlocked = [];
  for (const cat of Object.values(c.collections?.categories || {})) {
    for (const it of cat.items || []) {
      if (!it.id) continue;
      collection[it.id] = it.totalAmount ?? it.amount ?? 0;
      for (let t = 1; t <= (it.tier || 0); t++) unlocked.push(`${it.id}_${t}`);
    }
  }

  const crafted = [];
  for (const cat of Object.values(c.minions?.minions || {})) {
    for (const mn of cat.minions || []) for (const t of mn.tiers || []) crafted.push(`${minionId(mn.name)}_${t}`);
  }

  const pets = (c.pets?.pets || []).map((p) => ({ type: p.type, tier: String(p.rarity || '').toUpperCase(), exp: 0, active: !!p.active, heldItem: null }));

  // Items
  const items = { inventory: [], armor: [], equipment: [], wardrobe: [], enderchest: [], vault: [], accessories: [], fishing_bag: [], quiver: [], backpacks: [] };
  let museumTab = null;
  for (const tab of Array.isArray(inventory) ? inventory : []) {
    if (tab?.name === 'Museum') { museumTab = tab; continue; }
    const key = TAB[tab?.name];
    if (key) items[key].push(...convertAll(tab.items, idx));
  }
  const g = c.gear || {};
  items.armor = convertAll(g.armor?.armor, idx);
  items.equipment = convertAll(g.equipment?.equipment, idx);
  items.wardrobe = convertAll((g.wardrobe || []).flat(), idx);
  if (c.accessories?.accessories?.length) items.accessories = convertAll(c.accessories.accessories, idx);
  const hasInventory = Object.values(items).some((l) => l.length);

  const member = {
    leveling: { experience: stats?.skyblock_level?.xp || 0, completed_tasks: [] },
    currencies: { coin_purse: stats?.purse || 0 },
    fairy_soul: { total_collected: stats?.fairySouls?.found || 0 },
    accessory_bag_storage: { highest_magical_power: c.accessories?.magicalPower?.total || 0, selected_power: c.accessories?.selectedPower || null },
    player_data: { experience, unlocked_coll_tiers: unlocked, crafted_generators: crafted },
    jacobs_contest: { perks: { farming_level_cap: Math.max(0, farmingCap - 50) } },
    pets_data: { pets, pet_care: { pet_types_sacrificed: Array(Math.max(0, tamingCap - 50)).fill('?') } },
    slayer: { slayer_bosses },
    dungeons: {
      dungeon_types: {
        catacombs: { experience: d.level?.xp || 0, tier_completions: floors(d.catacombs, 0) },
        master_catacombs: { tier_completions: floors(d.master_catacombs, 1) },
      },
      player_classes,
      selected_dungeon_class: d.classes?.selectedClass || null,
    },
    mining_core: { experience: c.skills?.mining?.level?.xp || 0 },
    collection: Object.keys(collection).length ? collection : undefined,
    inventory: hasInventory ? { inv_contents: {} } : undefined,
    __items: items,
  };

  const profile = {
    profile_id: stats.profile_id,
    cute_name: stats.profile_cute_name,
    game_mode: stats.game_mode || 'normal',
    selected: true,
    banking: stats.bank == null ? undefined : { balance: stats.bank },
    members: { [uuid]: member },
  };
  // Other profiles are listed (so the picker works) but only the loaded one has data.
  const others = (stats.profiles || []).filter((p) => p.profile_id !== stats.profile_id)
    .map((p) => ({ profile_id: p.profile_id, cute_name: p.cute_name, game_mode: p.game_mode || 'normal', selected: false, members: {} }));

  const museumResp = museumTab
    ? { success: true, members: { [uuid]: { items: museumFromTab(museumTab, idx, neu.constants?.museum), special: [] } } }
    : null;
  return { profilesResp: { success: true, source: 'skycrypt', profiles: [profile, ...others] }, museumResp };
}
