// Talisman / accessory collector: missing accessories ranked by coins per Magical Power.
// SkyBlock XP: +1 per Magical Power, so this list doubles as an XP shopping list.
export const MP = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, SPECIAL: 3, 'VERY SPECIAL': 5 };
const ORDER = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

function rarityFromLore(lore) {
  const last = [...(lore || [])].reverse().find((l) => l.trim());
  if (!last) return null;
  const clean = last.replace(/^a /, '').trim();
  for (const r of ['VERY SPECIAL', 'SPECIAL', 'UNCOMMON', 'COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC']) if (clean.startsWith(r)) return r;
  return null;
}

export function accessoryReport({ summary, neu, prices, coster, limit = 60 }) {
  const misc = neu.constants.misc || {};
  const upgrades = misc.talisman_upgrades || {};
  const ignored = new Set(misc.ignored_talisman || []);
  const all = [...neu.items.values()].filter((it) => /ACCESSORY$/.test(it.type || '') && !ignored.has(it.id) && !/Rift/i.test(it.lore.join(' ')) );
  const allIds = new Set(all.map((a) => a.id));

  // downgrades: id -> lower tiers that it replaces
  const lowerOf = new Map();
  for (const [low, ups] of Object.entries(upgrades)) for (const u of ups) {
    if (!lowerOf.has(u)) lowerOf.set(u, []);
    lowerOf.get(u).push(low);
  }

  const bag = summary.items.accessories || [];
  const elsewhere = ['inventory', 'enderchest', 'backpacks', 'vault'].flatMap((k) => summary.items[k] || []).filter((i) => allIds.has(i.id));
  const ownedBag = new Map();
  for (const it of bag) {
    const r = rarityFromLore(it.lore) || neu.item(it.id)?.rarity;
    const prev = ownedBag.get(it.id);
    if (!prev || (MP[r] || 0) > prev.mp) ownedBag.set(it.id, { id: it.id, name: it.name, rarity: r, mp: MP[r] || 0, recomb: it.recomb });
  }
  const ownedAny = new Set([...ownedBag.keys(), ...elsewhere.map((i) => i.id)]);
  const supersededByOwned = (id) => (upgrades[id] || []).some((u) => ownedAny.has(u));

  const recBuy = []; const recManual = [];
  for (const a of all) {
    if (ownedAny.has(a.id) || supersededByOwned(a.id)) continue;
    const base = MP[a.rarity] || 0;
    const lowerOwned = (lowerOf.get(a.id) || []).map((l) => ownedBag.get(l)).filter(Boolean);
    const curMp = Math.max(0, ...lowerOwned.map((l) => l.mp));
    const gain = base - curMp;
    if (gain <= 0) continue;
    // Skip if a cheaper/equal lower tier is not owned: suggest lowest-tier entry point instead of the top if top is unpriced.
    const c = coster.cost(a.id);
    const entry = { id: a.id, name: a.name, rarity: a.rarity, mp: base, gain, replaces: lowerOwned.map((l) => l.name), wiki: a.wiki,
      unit: c.unit, method: c.method, coinsPerMp: c.unit ? c.unit / gain : null, requirements: a.requirements };
    if (c.unit) recBuy.push(entry); else recManual.push(entry);
  }
  recBuy.sort((x, y) => x.coinsPerMp - y.coinsPerMp);
  // Within a chain, only keep the best value step to avoid listing Talisman + Ring + Artifact of the same family.
  const seenFamily = new Set(); const buyList = [];
  const familyOf = (id) => { let cur = id; const seen = new Set(); while (lowerOf.has(cur) && !seen.has(cur)) { seen.add(cur); cur = lowerOf.get(cur)[0]; } return cur; };
  for (const e of recBuy) { const f = familyOf(e.id); if (seenFamily.has(f)) continue; seenFamily.add(f); buyList.push(e); }

  const recombPrice = prices.buy('RECOMBOBULATOR_3000')?.unit || null;
  const recombs = [...ownedBag.values()].filter((o) => !o.recomb && ORDER.includes(o.rarity) && o.rarity !== 'MYTHIC').map((o) => {
    const nextR = ORDER[ORDER.indexOf(o.rarity) + 1];
    const gain = (MP[nextR] || 0) - o.mp;
    return { ...o, nextRarity: nextR, gain, unit: recombPrice, coinsPerMp: recombPrice ? recombPrice / gain : null };
  }).sort((a, b) => b.gain - a.gain);

  const missingTotalMp = buyList.reduce((s, e) => s + e.gain, 0);
  return {
    magicalPower: summary.magicalPower,
    ownedCount: ownedBag.size,
    notInBag: elsewhere.filter((i) => !ownedBag.has(i.id)).map((i) => ({ id: i.id, name: i.name })),
    buy: buyList.slice(0, limit),
    buyAll: buyList,
    manual: recManual.sort((a, b) => b.gain - a.gain).slice(0, 40),
    recombs: recombs.slice(0, 30),
    potentialMp: missingTotalMp,
  };
}
