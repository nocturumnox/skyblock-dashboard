// Mayor-aware tips: what the current mayor and minister make better for this player, shown on the Mayor tab
// and as a strip on the tabs they touch. Election data: Hypixel /v2/resources/skyblock/election (no key needed).
import { $t, getLang } from '../../public/i18n.js';

const clean = (s) => String(s || '').replace(/§./g, '');

// Perk name (lower case) → tab it affects and a tip. `fn` can personalize the tip from the analysis.
const PERK_TIPS = {
  'marauder': { area: 'combat', tip: 'Dungeon reward chests are 20% cheaper. Open the Bedrock and Obsidian chests now.' },
  'ezpz': { area: 'combat', fn: (a) => a.dungeons?.missingFirstClears?.length
    ? $t`+10 dungeon score makes S runs easier. You have ${a.dungeons.missingFirstClears.length} floors never cleared (${a.dungeons.missingFirstClears.slice(0, 3).map((f) => f.id).join(', ')}${a.dungeons.missingFirstClears.length > 3 ? ', …' : ''}), worth +${a.dungeons.missingFirstClears.reduce((s, f) => s + (f.xp || 0), 0)} SkyBlock XP.`
    : $t('+10 dungeon score on every run. A good week to push Catacombs XP.') },
  'benediction': { area: 'combat', tip: 'Blessings are 25% stronger in dungeons.' },
  'mythological ritual': { area: 'pets', fn: (a) => (a.pets && !a.pets.ownsGriffin
    ? $t('Diana sells the Griffin Pet now. It is a new pet for you: +1 Pet Score at Common, +5 at Legendary.')
    : $t('Dig with your Griffin Pet and an Ancestral Spade for Mythological Creatures.')), also: [
    { area: 'bestiary', tip: 'Mythological Creatures are a Bestiary family you can only progress during the ritual.' },
    { area: 'accessories', tip: 'Minos Relic and Daedalus Stick only drop during the ritual. Their AH prices drop after it ends.' },
  ] },
  'pet xp buff': { area: 'pets', tip: 'Pets gain more XP. Level the pets closest to 100 now: each one at max level is +1 Pet Score.' },
  'sharing is caring': { area: 'pets', tip: 'All 3 Exp Share slots work. Put the pets you want at level 100 in them.' },
  'lucky!': { area: 'pets', tip: 'Extra Pet Luck: better pet drops this term.' },
  'mining fiesta': { area: 'hotm', tip: 'Mining Fiesta doubles drops in the mines. Great for powder and HotM XP.' },
  'mining xp buff': { area: 'hotm', tip: 'More Mining XP. Push your Mining skill and commissions now.' },
  'molten forge': { area: 'hotm', tip: 'Forging is faster. Start your long Forge items now.' },
  'prospection': { area: 'hotm', tip: 'Mining minions work faster.' },
  'farming simulator': { area: 'garden', tip: 'Extra Farming Fortune. A good time to push crop milestones.' },
  'goated': { area: 'garden', tip: 'Jacob\'s contests give better brackets. Join every contest this term.' },
  'pelt-pocalypse': { area: 'garden', tip: 'More pelts from Trevor. Do his hunts this term.' },
  'blooming business': { area: 'garden', tip: 'More Garden visitors with better rewards. Serve them for copper and unique-visitor milestones.' },
  'slayer xp buff': { area: 'combat', tip: 'More Slayer XP. Push the slayer level that gives the most SkyBlock XP.' },
  'pathfinder': { area: 'combat', tip: 'Rare slayer drops are more common.' },
  'slashed pricing': { area: 'combat', tip: 'Slayer quests cost half. Cheaper slayer levels this term.' },
  'moar skillz': { area: 'plan', tip: 'Skill XP is much higher. The best time to grind skill levels for SkyBlock XP.' },
  'turbo minions': { area: 'plan', tip: 'Minions work faster.' },
  'fishing xp buff': { area: 'skills', tip: 'More Fishing XP. Push your Fishing skill now.' },
  'fishing festival': { area: 'skills', tip: 'Fishing Festival: sharks every month this term.' },
  'shopping spree': { area: 'plan', tip: 'Higher NPC daily buy limits.' },
};
// Mayors worth waiting for, and why.
const WAIT_FOR = [
  { name: 'Diana', area: 'pets', why: 'Pet XP Buff and Sharing is Caring: your best time to level pets to 100.' },
  { name: 'Cole', area: 'hotm', why: 'Mining Fiesta and Mining XP: push your next HotM tier and powder.' },
  { name: 'Finnegan', area: 'garden', why: 'Farming perks: push Garden level and crop milestones.' },
  { name: 'Aatrox', area: 'combat', why: 'Slayer XP and cheaper quests: cheapest slayer levels.' },
  { name: 'Derpy', area: 'plan', why: 'MOAR SKILLZ: big skill XP boost, best for skill-level SkyBlock XP. Special candidate, every 8 SkyBlock years.' },
];

export function mayorReport({ electionResp, analysis }) {
  if (!electionResp?.mayor) return { available: false, tips: [] };
  const m = electionResp.mayor;
  const tips = [];
  const add = (perk, who) => {
    const t = PERK_TIPS[clean(perk.name).toLowerCase()];
    if (!t) { tips.push({ area: 'mayor', perk: clean(perk.name), who, text: clean(perk.description) }); return; }
    tips.push({ area: t.area, perk: clean(perk.name), who, text: t.fn ? t.fn(analysis) : $t(t.tip) });
    for (const x of t.also || []) tips.push({ area: x.area, perk: clean(perk.name), who, text: $t(x.tip) });
  };
  for (const p of m.perks || []) add(p, m.name);
  if (m.minister?.perk) add(m.minister.perk, m.minister.name);
  // Hypixel only has English descriptions, so German shows the tip for the perk instead when there is one.
  const describe = (p) => { const t = PERK_TIPS[clean(p?.name).toLowerCase()]; return getLang() === 'de' && t ? (t.fn ? t.fn(analysis) : $t(t.tip)) : clean(p?.description); };
  const current = electionResp.current?.candidates ? {
    year: electionResp.current.year,
    candidates: electionResp.current.candidates.map((c) => ({ name: c.name, votes: c.votes ?? null, perks: (c.perks || []).map((p) => ({ name: clean(p.name), minister: !!p.minister })) }))
      .sort((a, b) => (b.votes || 0) - (a.votes || 0)),
  } : null;
  return {
    available: true,
    mayor: { name: m.name, key: m.key, perks: (m.perks || []).map((p) => ({ name: clean(p.name), description: describe(p) })) },
    minister: m.minister ? { name: m.minister.name, perk: { name: clean(m.minister.perk?.name), description: describe(m.minister.perk) } } : null,
    year: m.election?.year ?? null, current, tips,
    waitFor: WAIT_FOR.filter((w) => w.name !== m.name && w.name !== m.minister?.name).map((w) => ({ ...w, why: $t(w.why) })),
  };
}
