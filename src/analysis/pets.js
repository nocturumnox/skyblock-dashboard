// Pets: Pet Score (3 SkyBlock XP per point), missing pets ranked by coins per score, pets to level next, best held item.
// Rules from the Fandom wiki "Pets" page: score per unique pet by best rarity (Common 1 … Mythic 6), +1 at max level.
import { $t } from '../../public/i18n.js';
export const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
export const MF_MILESTONES = [10, 25, 50, 75, 100, 130, 175, 225, 275, 325, 375, 450, 500];
export const PET_SCORE_XP = 3;

const rarityScore = (tier) => RARITIES.indexOf(tier) + 1;

export function petLevel(pet, petsConst) {
  const custom = petsConst.custom_pet_leveling?.[pet.type] || {};
  const maxLevel = custom.max_level || 100;
  const offset = custom.rarity_offset?.[pet.tier] ?? petsConst.pet_rarity_offset?.[pet.tier] ?? 0;
  let table = (petsConst.pet_levels || []).slice(offset, offset + maxLevel - 1);
  if (custom.pet_levels && custom.type === 1) table = table.concat(custom.pet_levels);
  table = table.slice(0, maxLevel - 1);
  let level = 1; let rest = pet.exp || 0;
  while (level < maxLevel && level - 1 < table.length && rest >= table[level - 1]) { rest -= table[level - 1]; level++; }
  const maxed = level >= maxLevel;
  const need = maxed ? 0 : table[level - 1];
  const total = table.reduce((a, b) => a + b, 0);
  return { level, maxLevel, maxed, progress: maxed ? 1 : rest / need, xpToMax: Math.max(0, total - (pet.exp || 0)) };
}

const pretty = (type, petsConst) => petsConst.id_to_display_name?.[type] || type.split('_').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');

export function petScore(pets, petsConst) {
  const best = new Map();
  for (const p of pets) {
    if (!RARITIES.includes(p.tier)) continue;
    const lv = petLevel(p, petsConst);
    const s = rarityScore(p.tier) + (lv.maxed ? 1 : 0);
    const prev = best.get(p.type);
    if (!prev || s > prev.score) best.set(p.type, { score: s, tier: p.tier, maxed: lv.maxed });
  }
  return { score: [...best.values()].reduce((a, b) => a + b.score, 0), best };
}

export function petsReport({ summary, neu, coster }) {
  const pc = neu.constants.pets || {};
  const pets = summary.pets || [];
  const { score, best } = petScore(pets, pc);
  const mf = MF_MILESTONES.filter((m) => score >= m).length;
  const nextMilestone = MF_MILESTONES.find((m) => score < m) || null;
  const prevMilestone = [...MF_MILESTONES].reverse().find((m) => score >= m) || 0;

  // Every pet NEU knows, as TYPE;rarityIndex.
  const catalog = new Map();
  for (const id of neu.items.keys()) {
    const m = /^([A-Z0-9_]+);([0-5])$/.exec(id);
    if (!m || !/PET$/.test(neu.item(id)?.type || '')) continue;
    if (!catalog.has(m[1])) catalog.set(m[1], []);
    catalog.get(m[1]).push(Number(m[2]));
  }

  const buy = [];
  for (const [type, idxs] of catalog) {
    const have = best.get(type);
    const haveScore = have ? rarityScore(have.tier) : 0;
    let pick = null;
    for (const i of idxs) {
      const gain = i + 1 - haveScore;
      if (gain <= 0) continue;
      const c = coster.cost(`${type};${i}`);
      if (!c?.unit) continue;
      const per = c.unit / gain;
      if (!pick || per < pick.coinsPerScore) pick = { id: `${type};${i}`, type, name: $t`${pretty(type, pc)} Pet`, rarity: RARITIES[i], gain, unit: c.unit, method: c.method, coinsPerScore: per, owned: have ? have.tier : null };
    }
    if (pick) buy.push(pick);
  }
  buy.sort((a, b) => a.coinsPerScore - b.coinsPerScore);

  const withLevels = pets.filter((p) => RARITIES.includes(p.tier)).map((p) => ({ ...p, name: `${pretty(p.type, pc)}`, skill: pc.pet_types?.[p.type] || null, ...petLevel(p, pc) }));
  const toLevel = withLevels.filter((p) => !p.maxed && best.get(p.type)?.tier === p.tier)
    .sort((a, b) => (b.active - a.active) || (b.level - a.level)).slice(0, 8);

  const itemName = (id) => (id ? neu.item(id)?.name || id.replace(/^PET_ITEM_/, '').split('_').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ') : null);
  const items = withLevels.filter((p) => p.active || p.level >= 50).sort((a, b) => (b.active - a.active) || (b.level - a.level)).slice(0, 8).map((p) => {
    let want = null; let why = '';
    if (!p.maxed && p.skill) { want = `PET_ITEM_${p.skill}_SKILL_BOOST_EPIC`; why = $t`levels it faster (${p.skill.toLowerCase()} XP)`; }
    else if (p.maxed && RARITIES.indexOf(p.tier) < 4) { want = 'PET_ITEM_TIER_BOOST'; why = $t`one rarity higher, more Pet Score`; }
    if (want && !neu.item(want)) want = null;
    const keep = !want || want === p.heldItem;
    const c = !keep ? coster.cost(want) : null;
    return { type: p.type, name: p.name, tier: p.tier, level: p.level, active: p.active, held: itemName(p.heldItem), heldId: p.heldItem,
      best: keep ? null : { id: want, name: itemName(want), why, unit: c?.unit ?? null, method: c?.method || null } };
  });

  return {
    score, sbXp: score * PET_SCORE_XP, magicFind: mf, nextMilestone, prevMilestone,
    uniquePets: best.size, totalPets: catalog.size, maxedPets: [...best.values()].filter((b) => b.maxed).length,
    ownsGriffin: best.has('GRIFFIN'),
    buy: buy.slice(0, 30), toLevel, items,
  };
}
