// Skills and Loadouts: what each skill's stats are now (from gear, pet and attributes we can see) and every upgrade that
// raises them, with live prices. Values are read from the NEU repo, so balance changes arrive with its daily refresh.
import { STATS, SKILLS, CONDITIONAL_ATTRIBUTES, ATTRIBUTE_GROUPS, PETS, ENCHANTS, FULL_SET_BONUS, LOADOUTS } from '../data/skillplan.js';
import { $t } from '../../public/i18n.js';
import { petLevel } from './pets.js';
import { perkStats } from './trees.js';
import { SKILL_STATS } from '../data/trees.js';

const TIERS = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE'];
const ARMOR = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const EQUIPMENT = { NECKLACE: 'NECKLACE', CLOAK: 'CLOAK', BELT: 'BELT', GLOVES: 'HANDS', BRACELET: 'HANDS' };
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const GEM_NAMES = { FF: 'PERIDOT', MF: 'JADE', MS: 'AMBER', FO: 'CITRINE', FS: 'AQUAMARINE', ST: 'JASPER', CD: 'ONYX' };
const MULTI_SLOTS = { UNIVERSAL: Object.values(GEM_NAMES), MINING: ['JADE', 'AMBER'], COMBAT: ['JASPER', 'ONYX'], OFFENSIVE: ['JASPER', 'ONYX'] };
const GEM_QUALITY = ['ROUGH', 'FLAWED', 'FINE', 'FLAWLESS', 'PERFECT'];
const snake = (stat) => STATS[stat].toLowerCase().replace(/ /g, '_');
const clean = (s) => String(s).replace(/§./g, '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
const round = (n) => Math.round(n * 100) / 100;
const gearLabel = (name, group) => (group === 'armor' ? $t`${name}-Rüstung` : $t`${name}-Ausrüstung`);
const reforgeKey = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const pretty = (s) => String(s).toLowerCase().split('_').map((w) => w && w[0].toUpperCase() + w.slice(1)).join(' ');

/** NEU item type without rarity words, e.g. "DUNGEON HELMET" → "HELMET". */
const typeOf = (id, neu, lore) => {
  const raw = neu.item(id)?.type || (lore?.length ? lore[lore.length - 1] : '');
  return clean(raw).replace(/^DUNGEON /, '');
};
export function slotOf(type) {
  const last = type.split(' ').pop();
  if (ARMOR.includes(last)) return { group: 'armor', slot: last };
  if (EQUIPMENT[last]) return { group: 'equipment', slot: EQUIPMENT[last] };
  return { group: 'tool', slot: 'TOOL' };
}

/** Rarity of an owned item: from its last lore line, else NEU's base rarity (+1 when recombobulated). */
export function rarityOf(it, neu) {
  for (let i = (it.lore || []).length - 1; i >= 0; i--) {
    const line = clean(it.lore[i]).replace(/^a /, '');
    if (!line) continue;
    const r = [...TIERS].reverse().find((t) => line.startsWith(t));
    if (r) return r;
    break;
  }
  const base = Math.max(0, TIERS.indexOf(neu.item(it.id)?.rarity));
  return TIERS[Math.min(TIERS.length - 1, base + (it.recomb ? 1 : 0))];
}

export function reforgeIndex(neu) {
  const byName = new Map();
  for (const r of Object.values(neu.constants.reforges || {})) byName.set(reforgeKey(r.reforgeName), r);
  for (const r of Object.values(neu.constants.reforgestones || {})) byName.set(reforgeKey(r.reforgeName), r);
  return byName;
}

const gemValue = (neu, gem, quality, rarity) => {
  const s = neu.constants.gemstones?.gemstoneTypes?.[gem]?.stats?.[quality] || {};
  return s[rarity] ?? s[TIERS[Math.min(TIERS.indexOf(rarity), 5)]] ?? 0;
};

function enchantValue(neu, id, level, statName) {
  const lore = neu.item(`${id};${level}`)?.lore;
  if (!lore) return 0;
  const m = new RegExp(`Grants \\+?([\\d.]+) ?${statName}`).exec(clean(lore.join(' ')));
  return m ? Number(m[1]) : 0;
}

/** One stat of one owned item: from its lore, or added up when there is none. */
export function itemStat(it, stat, neu, reforges) {
  const name = STATS[stat];
  for (const raw of it.lore || []) {
    const m = new RegExp(`^${name}: ([+-]?[\\d,.]+)`).exec(clean(raw));
    if (m) return Number(m[1].replace(/,/g, '')) || 0;
  }
  if (it.lore?.some((l) => /^[A-Z][A-Za-z ]+: \+\d/.test(clean(l)))) return 0; // full lore, stat simply not on it
  // Toolkit items come without lore: add up base stats, reforge, gems and enchants ourselves.
  const rarity = rarityOf(it, neu);
  let v = neu.item(it.id)?.stats?.[name] || 0;
  v += reforges.get(reforgeKey(it.reforge))?.reforgeStats?.[rarity]?.[snake(stat)] || 0;
  for (const [slot, q] of Object.entries(it.gems || {})) if (slot.startsWith(GEM_NAMES[stat] + '_')) v += gemValue(neu, GEM_NAMES[stat], q, rarity);
  for (const e of ENCHANTS) if (e.stat === stat && !e.perVisitor && it.enchants?.[e.id.toLowerCase()]) v += enchantValue(neu, e.id, it.enchants[e.id.toLowerCase()], name);
  if (stat === 'FF') v += it.dummies || 0;
  return v;
}

export function skillPlan({ summary, neu, prices, coster, owned, gardenResp = null, trees = [] }) {
  const reforges = reforgeIndex(neu);
  const visitors = gardenResp?.garden?.commission_data?.unique_npcs_served || 0;
  const stacks = summary.attributeStacks;
  const hotm = summary.hotm?.level || 0;
  const rows = [];
  const parts = Object.fromEntries(Object.keys(STATS).map((s) => [s, []]));
  const addPart = (stat, label, v) => { if (v) parts[stat].push([label, round(v)]); };

  // ---------- buying ----------
  const buy = (id) => { const b = prices.buy(id); return b ? { id, unit: b.unit, ah: b.source === 'ah' } : null; };
  /** What the Preis-Wächter watches: price ids of one unit, how many units, price of one. */
  const one = (b, q = 1) => ({ parts: [[b.id, 1]], q, unit: b.unit });
  const bookId = (id, level) => `ENCHANTMENT_${id}_${level}`;
  /** Cheapest way to an enchant level: the book itself, or 2^n lower books combined (up to level V). */
  const book = (id, level) => {
    let best = null;
    for (let m = level; m >= 1; m--) {
      if (m < level && level > 5) break;
      const b = buy(bookId(id, m)) || buy(`${id};${m}`);
      const n = 2 ** (level - m);
      if (b && (!best || b.unit * n < best.cost)) best = { ...b, level: m, count: n, cost: b.unit * n };
    }
    return best;
  };
  const push = (r) => {
    if (!(r.g > 0) || !(r.c > 0)) return;
    rows.push({ t: '', k: null, grp: null, rep: null, u: r.id, ...r, g: round(r.g), c: Math.round(r.c), p: r.c / r.g });
  };

  // ---------- owned gear ----------
  const all = Object.values(summary.items).flat().filter((it) => it?.id && !it.id.includes(';'));
  const stat_ = (it, stat) => itemStat(it, stat, neu, reforges);
  function bestGear(sk) {
    const best = new Map();
    for (const it of all) {
      const type = typeOf(it.id, neu, it.lore);
      const s = slotOf(type);
      if (s.group === 'tool' && !sk.tool.some((t) => type === t || type.endsWith(' ' + t))) continue;
      let score = 0;
      sk.set.forEach((stat, i) => { score += stat_(it, stat) * (i ? 0.1 : 1); });
      // A tool without the stat yet is still your tool; armor without it is not farming armor.
      if (s.group === 'tool') score += 0.001 * (1 + TIERS.indexOf(rarityOf(it, neu)));
      if (!(score > 0)) continue;
      if (!best.has(s.slot) || score > best.get(s.slot).score) best.set(s.slot, { it, score, ...s, type, rarity: rarityOf(it, neu) });
    }
    return [...best.values()];
  }
  const setOf = (id) => Object.entries(neu.constants.museum?.sets_to_items || {}).find(([, v]) => v.includes(id))?.[0] || null;
  /** Set name as the game writes it: the first piece without its slot word ("Fermento Helmet" → "Fermento"). */
  const setName = (key) => {
    const first = neu.item(neu.constants.museum?.sets_to_items?.[key]?.[0])?.name || '';
    const m = /^(?:[^\w]*)(.+?)(?:'s)? (?:Helmet|Chestplate|Leggings|Boots|Belt|Cloak|Necklace|Gloves|Gauntlet|Bracelet)$/.exec(first);
    return m ? m[1] : pretty(key.replace(/_ARMOR$|_NEW$/, ''));
  };
  const groupName = (list, group) => {
    const g = list.filter((x) => x.group === group);
    if (!g.length) return null;
    if (group === 'tool') return neu.item(g[0].it.id)?.name || g[0].it.name || pretty(g[0].it.id);
    const sets = new Set(g.map((x) => setOf(x.it.id)));
    return sets.size === 1 && !sets.has(null) ? gearLabel(setName([...sets][0]), group) : g.length === 1 ? neu.name(g[0].it.id) : group === 'armor' ? $t`deine Rüstung` : $t`deine Ausrüstung`;
  };
  const fullSetBonus = (ids) => {
    for (const [k, v] of Object.entries(FULL_SET_BONUS)) if (ARMOR.every((s) => ids.includes(`${k}_${s}`))) return v;
    return 0;
  };
  const meets = (id) => {
    const missing = [];
    for (const r of neu.item(id)?.requirements || []) {
      let m = /^(\w+) Skill (\d+)/.exec(r);
      if (m) { const lv = summary.skills[m[1].toUpperCase()]?.level; if (lv != null && lv < Number(m[2])) missing.push(`${m[1]} ${m[2]}`); continue; }
      m = /Heart of the Mountain Tier (\d+)/.exec(r);
      if (m && hotm < Number(m[1])) missing.push(`HotM ${m[1]}`);
    }
    return missing;
  };

  // ---------- per skill: gear upgrades ----------
  for (const [skill, [stat, per]] of Object.entries(SKILL_STATS)) addPart(stat, $t`Skill-Level`, per * (summary.skills[skill]?.level || 0));
  for (const [stat, by] of Object.entries(perkStats(trees))) for (const [tree, v] of Object.entries(by)) addPart(stat, $t`${tree}-Perks`, v);
  const gearOf = {};
  for (const sk of SKILLS) {
    const gear = bestGear(sk);
    gearOf[sk.id] = gear;
    for (const stat of sk.stats) for (const g of ['armor', 'equipment', 'tool']) addPart(stat, groupName(gear, g), gear.filter((x) => x.group === g).reduce((a, x) => a + stat_(x.it, stat), 0));
    if (sk.id === 'farm') addPart('FF', $t`Set-Bonus`, fullSetBonus(gear.map((x) => x.it.id)));

    for (const group of ['armor', 'equipment', 'tool']) {
      const pieces = gear.filter((x) => x.group === group);
      if (!pieces.length) continue;
      const on = groupName(gear, group);
      const tag = `${sk.id}-${group}`;
      for (const stat of sk.stats) {
        reforgeRows({ sk, stat, pieces, group, on, tag });
        gemRows({ stat, pieces, on, tag });
      }
      for (const e of ENCHANTS.filter((x) => x.skill === sk.id && x.slot === group)) enchantRows({ e, pieces, on, tag });
      if (sk.id === 'farm' && group === 'tool') {
        const it = pieces[0].it; const n = 5 - (it.dummies || 0); const b = buy('FARMING_FOR_DUMMIES');
        if (n > 0 && b) push({ id: `dummies-${it.id}`, stat: 'FF', n: `Farming for Dummies ×${n}`, on, g: n, c: b.unit * n, ah: b.ah, grp: tag, w: one(b, n), buy: `${n} Farming for Dummies`, cmd: 'Farming for Dummies',
          steps: [$t`${n} Bücher Farming for Dummies im Bazaar kaufen`, $t`Zum Amboss gehen`, $t`Bücher nacheinander auf das Werkzeug`] });
      }
      if (sk.id === 'wood') {
        const free = pieces.filter((x) => !/sweep/.test(x.it.boosters || '') && !(x.it.lore || []).some((l) => /sweep booster/i.test(l)));
        const b = buy('SWEEP_BOOSTER'); const n = free.length; const each = group === 'tool' ? 5 : group === 'armor' ? 3 : 2;
        if (n && b) push({ id: `booster-${tag}`, stat: 'SW', n: `Sweep Booster${n > 1 ? ` ×${n}` : ''}`, on, g: each * n, c: b.unit * n, ah: b.ah, grp: tag, w: one(b, n), buy: `${n} Sweep Booster`, cmd: 'Sweep Booster',
          steps: [$t`${n} Sweep Booster im Bazaar kaufen`, $t`Zum Amboss gehen`, n > 1 ? $t`Je einen Booster pro Teil` : $t`Mit dem Booster kombinieren`] });
      }
      if (sk.id === 'mine' && group === 'tool' && pieces[0].type.endsWith('DRILL')) engineRows(pieces[0], on, tag);
    }
    if (!sk.noNewGear && sk.set.length) newGearRows(sk, gear);
  }

  function reforgeRows({ stat, pieces, group, on, tag }) {
    const key = snake(stat); const options = [];
    for (const stone of Object.values(neu.constants.reforgestones || {})) {
      const it = stone.itemTypes; let gain = 0; let apply = 0; let n = 0; const old = new Set();
      for (const p of pieces) {
        const fits = typeof it === 'object' ? (it.internalName || []).includes(p.it.id)
          : String(it).replace(/_/g, ' ').split('/').some((t) => (t === 'ARMOR' && p.group === 'armor') || (t === 'EQUIPMENT' && p.group === 'equipment') || p.type === t || p.type.endsWith(' ' + t)
            || (t === 'PICKAXE' && /DRILL|GAUNTLET/.test(p.type)) || (t === 'ROD' && p.type === 'FISHING ROD') || (t === 'SWORD' && p.type === 'LONGSWORD'));
        const val = fits ? stone.reforgeStats?.[p.rarity]?.[key] || 0 : 0;
        if (!val) continue;
        const cur = reforges.get(reforgeKey(p.it.reforge));
        const d = val - (cur?.reforgeStats?.[p.rarity]?.[key] || 0);
        if (d <= 0) continue;
        gain += d; apply += stone.reforgeCosts?.[p.rarity] || 0; n++;
        if (cur) old.add(cur.reforgeName);
      }
      const b = n && buy(stone.internalName);
      if (!b || meets(stone.internalName).length) continue;
      const name = neu.name(stone.internalName);
      options.push({ id: `reforge-${tag}-${stat}-${stone.internalName}`, stat, n: $t`${stone.reforgeName}-Reforge${n > 1 ? ` ×${n}` : ''}`, on, g: gain, c: b.unit * n + apply, ah: b.ah,
        k: `reforge-${tag}`, u: `reforge-${tag}-${stone.internalName}`, grp: tag, t: old.size ? $t`Ersetzt ${[...old].join(', ')}` : '', w: one(b, n), buy: `${n} ${name}`, cmd: name,
        steps: [$t`${n} ${name} ${b.ah ? $t`im Auktionshaus` : $t`im Bazaar`} kaufen`, $t`Zum Reforge-Amboss hinten beim Blacksmith im Hub gehen`, n > 1 ? $t`Alle ${n} Teile nacheinander umschmieden` : $t`${group === 'tool' ? $t`Werkzeug` : $t`Teil`} links, Stein rechts einlegen und bestätigen`] });
    }
    twoBest(options).forEach(push);
  }
  /** Cheapest per point, plus the strongest one when that is a different upgrade. */
  function twoBest(options) {
    if (!options.length) return [];
    const cheap = [...options].sort((a, b) => a.c / a.g - b.c / b.g)[0];
    const strong = [...options].sort((a, b) => b.g - a.g || a.c - b.c)[0];
    return cheap === strong || strong.g <= cheap.g ? [cheap] : [cheap, strong];
  }

  function gemRows({ stat, pieces, on, tag }) {
    const gem = GEM_NAMES[stat];
    if (!gem) return;
    for (const direct of [true, false]) for (const quality of ['FINE', 'FLAWLESS']) {
      let gain = 0; let cost = 0; let n = 0; let gems = 0; let opened = 0; let ok = true;
      const unit = buy(`${quality}_${gem}_GEM`);
      if (!unit) continue;
      for (const p of pieces) for (const [slot, unlock] of Object.entries(neu.constants.gemstonecosts?.[p.it.id] || {})) {
        const kind = slot.replace(/_\d+$/, '');
        if (direct ? kind !== gem : !(MULTI_SLOTS[kind] || []).includes(gem)) continue;
        const cur = p.it.gems?.[slot];
        // A multi slot with a gem in it stays as it is: replacing it would cost another stat.
        if (!direct && cur) continue;
        const have = GEM_QUALITY.indexOf(cur);
        if (have >= GEM_QUALITY.indexOf(quality) || (quality === 'FLAWLESS' && have < 2)) continue;
        gain += gemValue(neu, gem, quality, p.rarity) - (have >= 0 ? gemValue(neu, gem, cur, p.rarity) : 0);
        cost += unit.unit; n++; gems++;
        if (unlock.length && !cur && !(p.it.gemsUnlocked || []).includes(slot)) {
          opened++;
          for (const u of unlock) {
            const i = u.lastIndexOf(':'); const id = u.slice(0, i); const cnt = Number(u.slice(i + 1)) || 1;
            if (id === 'SKYBLOCK_COIN') { cost += cnt; continue; }
            const b = buy(id); if (!b) { ok = false; continue; }
            cost += b.unit * cnt; if (id === `${quality}_${gem}_GEM`) gems += cnt;
          }
        }
      }
      if (!n || !ok) continue;
      const name = `${pretty(quality)} ${pretty(gem)}`;
      push({ id: `gem-${tag}-${stat}-${quality}-${direct ? 'd' : 'm'}`, stat, n: `${name}${n > 1 ? ` ×${n}` : ''}${direct ? '' : $t` in freie Slots`}`, on, g: gain, c: cost, ah: unit.ah, k: `gem-${tag}-${direct ? gem : 'multi'}`, grp: tag,
        t: opened ? $t`${opened === 1 ? $t`1 Slot wird` : $t`${opened} Slots werden`} freigeschaltet` : '', w: one(unit, gems), buy: `${gems} ${name} Gemstone`, cmd: `${name} Gemstone`,
        steps: [$t`${gems} ${name} im Bazaar kaufen`, $t`Zum Gemstone Grinder bei Geo gehen`, opened ? $t`Slots freischalten${direct ? '' : $t` (dafür brauchst du auch andere Gemstones)`} und Steine einsetzen` : $t`Steine einsetzen, die Slots sind schon offen`] });
    }
  }

  function enchantRows({ e, pieces, on, tag }) {
    const low = e.id.toLowerCase(); const name = STATS[e.stat]; const options = [];
    for (let level = 1; level <= 10; level++) {
      const value = e.perVisitor ? (Number(/Grants ([\d.]+)/.exec(clean((neu.item(`${e.id};${level}`)?.lore || []).join(' ')))?.[1]) || 0) * visitors : enchantValue(neu, e.id, level, name);
      if (!value) continue;
      let gain = 0; let n = 0;
      for (const p of pieces) {
        const cur = p.it.enchants?.[low] || 0;
        if (cur >= level) continue;
        if (e.ultimate && !cur && Object.keys(p.it.enchants || {}).some((x) => x.startsWith('ultimate_'))) continue;
        const had = !cur ? 0 : e.perVisitor ? (value / level) * cur : enchantValue(neu, e.id, cur, name);
        gain += value - had; n++;
      }
      const b = n && book(e.id, level);
      if (!b) continue;
      const label = `${pretty(e.id.replace('ULTIMATE_', ''))}`;
      const total = b.count * n; const what = `${label} ${ROMAN[b.level]}`;
      options.push({ id: `ench-${tag}-${e.id}-${level}`, stat: e.stat, n: `${label} ${ROMAN[level]}${n > 1 ? ` ×${n}` : ''}`, on, g: gain, c: b.cost * n, ah: b.ah, k: `ench-${tag}-${e.id}`, grp: tag, t: e.note ? $t(e.note) : '',
        w: one(b, total), buy: `${total} ${what}`, cmd: what, steps: [$t`${total} ${total > 1 ? $t`Bücher` : $t`Buch`} ${what} ${b.ah ? $t`im Auktionshaus` : $t`im Bazaar`} kaufen`, b.count > 1 ? $t`Am Amboss zu Stufe ${ROMAN[level]} kombinieren` : $t`Zum Amboss gehen`, n > 1 ? $t`Jedes Teil mit einem Buch kombinieren` : $t`Mit dem Teil kombinieren`] });
    }
    twoBest(options).forEach(push);
  }

  function engineRows(p, on, tag) {
    const val = (id, stat) => { const m = new RegExp(`\\+([\\d,]+) ${STATS[stat]}`).exec(clean((neu.item(id)?.lore || []).join(' | '))); return m ? Number(m[1].replace(/,/g, '')) : 0; };
    for (const stat of ['MF', 'MS']) {
      const options = [];
      for (const it of neu.items.values()) {
        if (!/DRILL_ENGINE$/.test(it.id) || meets(it.id).length) continue;
        const b = buy(it.id); const gain = val(it.id, stat) - (p.it.drillEngine ? val(p.it.drillEngine, stat) : 0);
        if (b && gain > 0) options.push({ id: `engine-${stat}-${it.id}`, stat, n: it.name, on, g: gain, c: b.unit, ah: b.ah, k: 'engine', u: `engine-${it.id}`, grp: tag, t: p.it.drillEngine ? $t`Ersetzt ${neu.name(p.it.drillEngine)}` : '', w: one(b), buy: `1 ${it.name}`, cmd: it.name,
          steps: [$t`${it.name} kaufen`, $t`Zum Drill Mechanic gehen`, $t`Engine in den Drill einsetzen`] });
      }
      twoBest(options).forEach(push);
    }
  }

  function newGearRows(sk, gear) {
    const base = (id, stat) => neu.item(id)?.stats?.[STATS[stat]] || 0;
    const priceOf = (id) => {
      const b = buy(id); const c = coster.cost(id);
      if (c?.unit && ['craft', 'forge'].includes(c.method) && (!b || c.unit < b.unit * 0.9)) return { unit: c.unit, craft: c.method, ah: false };
      return b;
    };
    const bySlot = new Map(gear.map((g) => [g.slot, g]));
    const candidates = [];
    for (const [key, ids] of Object.entries(neu.constants.museum?.sets_to_items || {})) {
      const slots = ids.map((id) => ({ id, ...slotOf(typeOf(id, neu)) }));
      if (slots.length < 2 || slots.some((s) => s.group === 'tool' || !neu.item(s.id)) || new Set(slots.map((s) => s.slot)).size !== slots.length) continue;
      candidates.push({ key, name: gearLabel(setName(key), slots[0].group), group: slots[0].group, slots });
    }
    for (const it of neu.items.values()) {
      const type = typeOf(it.id, neu);
      if (!sk.noNewTool && sk.tool.some((t) => type === t) && !it.id.includes(';')) candidates.push({ key: it.id, name: it.name, group: 'tool', slots: [{ id: it.id, group: 'tool', slot: 'TOOL' }] });
    }
    for (const stat of sk.stats) for (const group of ['armor', 'equipment', 'tool']) {
      const options = [];
      for (const c of candidates) {
        if (c.group !== group) continue;
        const need = c.slots.filter((s) => !owned.has(s.id));
        if (!need.length || c.slots.some((s) => meets(s.id).length)) continue;
        // Never recommend gear that gives this stat but loses the skill's main stat.
        let gain = 0; let main = 0;
        for (const s of c.slots) { const cur = bySlot.get(s.slot)?.it.id; gain += base(s.id, stat) - (cur ? base(cur, stat) : 0); main += base(s.id, sk.set[0]) - (cur ? base(cur, sk.set[0]) : 0); }
        if (group === 'armor' && stat === 'FF') { const b = fullSetBonus(c.slots.map((s) => s.id)) - fullSetBonus(gear.map((x) => x.it.id)); gain += b; main += b; }
        if (gain <= 0 || main < 0) continue;
        const pr = need.map((s) => priceOf(s.id));
        if (pr.some((x) => !x)) continue;
        const craft = pr.some((x) => x.craft); const n = need.length;
        const names = need.map((s) => neu.name(s.id));
        const old = [...new Set(c.slots.map((s) => bySlot.get(s.slot)?.it.id).filter(Boolean))];
        options.push({ id: `gear-${stat}-${c.key}`, stat, n: c.name, on: old.length ? $t`ersetzt ${group === 'tool' ? neu.name(old[0]) : groupName(gear, group)}` : 'neu', g: gain, c: pr.reduce((a, x) => a + x.unit, 0), ah: !craft && pr.some((x) => x.ah), craft, k: `gear-${sk.id}-${group}`, u: `gear-${c.key}`, rep: old.length ? `${sk.id}-${group}` : null,
          t: old.length ? $t`Reforge, Bücher und Steine fangen neu an` : '', buy: n === 1 ? `1 ${names[0]}` : $t`${n} Teile ${c.name}`, cmd: n === 1 ? names[0] : setName(c.key), item: need[0].id, w: craft ? null : { parts: pr.map((x) => [x.id, 1]), q: 1, unit: pr.reduce((a, x) => a + x.unit, 0) },
          steps: [craft ? $t`Craften ist günstiger als kaufen: ${names.join(', ')}` : $t`Kaufen: ${names.join(', ')}`, craft ? $t`Zutaten im Bazaar kaufen und im Recipe Book craften` : $t`Günstigstes Sofortkauf-Angebot nehmen`, group === 'tool' ? $t`Werkzeug benutzen, danach neu verzaubern` : $t`Anziehen und als Loadout speichern`] });
      }
      twoBest(options).forEach(push);
    }
  }

  // ---------- attributes ----------
  const attrs = {}; // by NEU key and by ability name, since a few keys differ from the name
  const table = neu.constants.attribute_shards?.attribute_levelling || {};
  const held = new Map((summary.shardsOwned || []).map((s) => [`SHARD_${s.type}`, s.amount_owned || 0]));
  const byName = Object.fromEntries(Object.entries(STATS).map(([k, v]) => [v, k]));
  for (const a of neu.constants.attribute_shards?.attributes || []) {
    const key = /^ATTRIBUTE_SHARD_(.+);1$/.exec(a.internalName || '')?.[1]?.toLowerCase();
    if (!key) continue;
    const text = clean((neu.item(a.internalName)?.lore || []).slice(0, 6).join(' ')).split(/ ?You can /)[0];
    const flat = /Grants \+([\d.]+) ([A-Z][A-Za-z ]+?)\.$/.exec(text);
    let effects = [];
    const cond = CONDITIONAL_ATTRIBUTES[key] || CONDITIONAL_ATTRIBUTES[a.abilityName.toLowerCase().replace(/ /g, '_')];
    if (cond) { const m = /\+([\d.]+)/.exec(text); if (m) effects = [[cond[0], Number(m[1])]]; }
    else if (flat && byName[flat[2]]) effects = [[byName[flat[2]], Number(flat[1])]];
    else if (key === 'ultimate_dna') { const m = /\+([\d.]+)/.exec(text); if (m) effects = ['MF', 'FF', 'FO'].map((s) => [s, Number(m[1])]); }
    if (!effects.length) continue;
    const costs = table[a.rarity] || [];
    const have = stacks?.[key] || 0; let level = 0; let used = 0;
    while (level < costs.length && have >= used + costs[level]) used += costs[level++];
    attrs[a.abilityName.toLowerCase().replace(/[^a-z]+/g, '_')] = attrs[key] = { key, name: a.abilityName, shard: `${a.displayName} Shard`, level, max: costs.length };
    const target = level < 5 ? 5 : costs.length;
    const shards = costs.slice(0, target).reduce((x, y) => x + y, 0) - have;
    const inBox = Math.min(shards, held.get(a.bazaarName) || 0);
    const b = buy(a.bazaarName);
    for (const [stat, per] of effects) {
      if (!ATTRIBUTE_GROUPS[key]) addPart(stat, a.abilityName, per * level);
      if (level >= target || shards <= 0 || !b) continue;
      const need = shards - inBox;
      push({ id: `attr-${key}-${target}-${stat}`, u: `attr-${key}-${target}`, attr: key, a: 1, stat, n: $t`${a.abilityName} bis Stufe ${ROMAN[target]}`, on: $t`Attribut`, g: per * (target - level), c: Math.max(1, b.unit * need), ah: b.ah, k: ATTRIBUTE_GROUPS[key] || null,
        t: [cond && $t(cond[1]), level ? $t`Du hast Stufe ${ROMAN[level]}` : '', inBox ? $t`${inBox} Shards hast du schon` : ''].filter(Boolean).join('. '),
        w: need ? one(b, need) : null, buy: `${need} ${a.displayName} Shard`, cmd: `${a.displayName} Shard`,
        steps: [need ? $t`${need} ${a.displayName} Shards im Bazaar kaufen` : $t`Du hast schon alle Shards`, $t`In die Hunting Box legen (Rechtsklick mit dem Shard)`, $t`In der Hunting Box einlösen, bis Stufe ${ROMAN[target]} erreicht ist`] });
    }
  }

  // ---------- pets ----------
  const petsConst = neu.constants.pets || {};
  const petValue = (type, tier, level, sources) => {
    const nums = neu.constants.petnums?.[type]?.[tier]; const lo = nums?.['1']; const hi = nums?.['100'];
    if (!lo || !hi) return 0;
    const at = (f) => { const a = Number(f(lo)) || 0; const b = Number(f(hi)) || 0; return a + ((b - a) * (Math.min(level, 100) - 1)) / 99; };
    return sources.reduce((sum, s) => sum + (typeof s === 'string' ? at((n) => n.statNums?.[s]) : Array.isArray(s) ? at((n) => n.otherNums?.[s[0]]) * hotm : at((n) => n.otherNums?.[s])), 0);
  };
  const petName = (type) => petsConst.id_to_display_name?.[type] || pretty(type);
  const mine = (summary.pets || []).filter((p) => TIERS.includes(p.tier)).map((p) => ({ ...p, ...petLevel(p, petsConst) }));
  const bestMine = (type) => mine.filter((p) => p.type === type).sort((a, b) => TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier) || b.level - a.level)[0] || null;
  const petNow = {};
  for (const [type, stats] of Object.entries(PETS)) for (const [stat, [src]] of Object.entries(stats)) {
    for (const p of mine.filter((x) => x.type === type)) {
      const v = petValue(type, p.tier, p.level, src);
      if (v > (petNow[stat]?.v || 0)) petNow[stat] = { v, type, level: p.level, tier: p.tier };
    }
  }
  for (const [stat, x] of Object.entries(petNow)) addPart(stat, $t`Pet ${petName(x.type)}`, x.v);
  const petRow = (type, extra) => {
    const b = buy(`${type};4`); const name = petName(type); const have = bestMine(type);
    if (!b) return null;
    return { pet: type, u: `pet-${type}`, n: `Legendary ${name}`, on: $t`Pet`, c: b.unit, ah: true, k: 'pet', w: one(b), buy: `1 ${name}`, cmd: name,
      t: [$t`Wert auf Level 100`, have ? $t`du hast ${pretty(have.tier)}, Level ${have.level}` : ''].filter(Boolean).join(', '),
      steps: [$t`Im Auktionshaus nach Legendary ${name} suchen`, $t`Günstigstes Sofortkauf-Angebot nehmen`, $t`Im Pet-Menü aktivieren und leveln`], ...extra };
  };
  for (const [type, stats] of Object.entries(PETS)) for (const [stat, [src, note]] of Object.entries(stats)) {
    if (bestMine(type) && TIERS.indexOf(bestMine(type).tier) >= 4) continue; // owned: level it, no need to buy
    const full = petValue(type, 'LEGENDARY', 100, src); const gain = full - (petNow[stat]?.v || 0);
    const r = gain > 0 && petRow(type, { id: `pet-${type}-${stat}`, stat, g: gain, k: type === 'OWL' ? null : 'pet' });
    if (r) push({ ...r, t: [note && $t(note), r.t].filter(Boolean).join('. ') });
  }
  // Green Bandana on the farming pet: +4 Farming Fortune per Garden level.
  const cow = mine.find((p) => p.type === petNow.FF?.type);
  const gardenXp = gardenResp?.garden?.garden_experience;
  if (cow && gardenXp != null && cow.heldItem !== 'GREEN_BANDANA') {
    let lv = 0; let rest = gardenXp; for (const x of neu.constants.garden?.garden_exp || []) { if (rest < x) break; rest -= x; lv++; }
    const b = buy('GREEN_BANDANA');
    if (b && lv) push({ id: 'bandana', stat: 'FF', n: 'Green Bandana', on: $t`Pet ${petName(cow.type)}`, g: 4 * lv, c: b.unit, ah: b.ah, t: $t`+4 pro Garden-Level, du hast ${lv}${cow.heldItem ? $t`. Ersetzt das jetzige Pet-Item` : ''}`, w: one(b), buy: '1 Green Bandana', cmd: 'Green Bandana',
      steps: [$t`Green Bandana im Auktionshaus suchen`, $t`Günstigstes Sofortkauf-Angebot nehmen`, $t`Pet-Menü öffnen, mit der Bandana Rechtsklick auf ${petName(cow.type)}`] });
  }

  // ---------- loadouts ----------
  const loadouts = [];
  for (const [skill, purposes] of Object.entries(LOADOUTS)) for (const [purpose, def] of Object.entries(purposes)) {
    const gear = gearOf[skill];
    const pets = def.pets.map(([type, text]) => {
      const have = bestMine(type);
      let row = rows.find((r) => r.pet === type);
      if (!row && !have) { const r = petRow(type, { id: `pet-${type}`, stat: null, g: 0, p: 0 }); if (r) { row = { grp: null, rep: null, ...r, c: Math.round(r.c) }; rows.push(row); } }
      return { type, name: petName(type), text: $t(text), have: have ? { tier: pretty(have.tier), level: have.level, active: have.active } : null, row: row?.id || null, price: row?.c ?? null };
    });
    loadouts.push({ skill, purpose: $t(purpose), pets,
      gear: [['armor', $t`Rüstung`], ['equipment', $t`Ausrüstung`], ['tool', $t`Werkzeug`]].map(([g, label]) => ({ label, name: groupName(gear, g), count: gear.filter((x) => x.group === g).length })),
      attrs: def.attrs.filter((k) => attrs[k]).map((k) => ({ ...attrs[k], row: rows.find((r) => r.attr === attrs[k].key)?.id || null })) });
  }

  function farmTool() {
    const t = (gearOf.farm || []).filter((x) => x.group === 'tool');
    return t.length ? { label: groupName(gearOf.farm, 'tool'), ff: stat_(t[0].it, 'FF') } : null;
  }
  const xpTable = neu.constants.leveling?.leveling_xp || [];
  return {
    skills: SKILLS.map((s) => { const v = summary.skills[s.key]; return { id: s.id, name: s.name, level: v?.level || 0, cap: v?.cap || s.max, max: Math.max(s.max, v?.cap || 0), progress: v?.progress || 0, xp: v?.xp || 0, known: Boolean(v), stats: s.stats, tip: $t(s.tip) }; }),
    // The one farming tool counted in the Farming Fortune above; coins.js swaps it for the tool of each crop.
    farmTool: farmTool(),
    stats: Object.fromEntries(Object.entries(STATS).map(([k, name]) => [k, { name, now: round(parts[k].reduce((a, [, v]) => a + v, 0)), parts: parts[k] }])),
    rows, loadouts, xpTable,
    known: { attributes: Boolean(stacks), inventory: Boolean(summary.apiFlags.inventory), garden: Boolean(gardenResp?.garden) },
  };
}
