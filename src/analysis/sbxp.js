// Estimate SkyBlock XP per category from profile data, and what the next steps are worth.
import { $t } from '../../public/i18n.js';
import * as X from '../data/sbxp.js';

const PET_RARITY = { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, MYTHIC: 6 };

export function skillSbXp(level) { let s = 0; for (let l = 1; l <= level; l++) s += X.skillLevelXp(l); return s; }

export function sbxpBreakdown(summary, { maxSouls = 0 } = {}) {
  const cats = [];
  const skillRows = X.SB_SKILLS.map((k) => {
    const s = summary.skills[k];
    if (!s) return null;
    return { skill: k, level: s.level, cap: s.cap, earned: skillSbXp(s.level), max: skillSbXp(s.cap), nextLevelXp: s.maxed ? 0 : X.skillLevelXp(s.level + 1), xpToNext: s.xpToNext };
  }).filter(Boolean);
  cats.push({ key: 'skills', title: $t`Skill levels`, earned: sum(skillRows, 'earned'), max: sum(skillRows, 'max') });

  let cataXp = 0; for (let l = 1; l <= summary.dungeons.catacombs.level; l++) cataXp += X.catacombsLevelXp(l);
  cats.push({ key: 'catacombs', title: $t`Catacombs level`, earned: cataXp, max: X.CATEGORY_MAX.catacombs });
  const classXp = Object.values(summary.dungeons.classes).reduce((a, c) => a + c.level * X.classLevelXp, 0);
  cats.push({ key: 'classes', title: $t`Dungeon class levels`, earned: classXp, max: X.CATEGORY_MAX.classes });
  let floors = 0;
  for (const f of Object.keys(summary.dungeons.floors)) floors += X.floorXp[f] || 0;
  floors += Object.keys(summary.dungeons.mmFloors).filter((f) => f !== '0').length * X.masterFloorXp;
  cats.push({ key: 'floors', title: $t`Dungeon floor completions`, earned: floors, max: X.CATEGORY_MAX.floors });

  let slayer = 0;
  for (const s of Object.values(summary.slayers)) for (let l = 1; l <= Math.min(X.slayerLevelXp.length - 1, s.level); l++) slayer += X.slayerLevelXp[l];
  cats.push({ key: 'slayer', title: $t`Slayer levels`, earned: slayer, max: X.CATEGORY_MAX.slayer });

  cats.push({ key: 'accessories', title: $t`Magical Power`, earned: summary.magicalPower * X.mpXp, max: X.CATEGORY_MAX.accessories });
  cats.push({ key: 'fairySouls', title: $t`Fairy Souls`, earned: Math.floor(summary.fairySouls / 5) * X.fairySoulXpPer5, max: Math.max(X.CATEGORY_MAX.fairySouls, Math.floor(maxSouls / 5) * X.fairySoulXpPer5) });
  cats.push({ key: 'collections', title: $t`Collection milestones`, earned: summary.unlockedCollTiers.length * X.collectionTierXp, max: X.CATEGORY_MAX.collections });

  let minion = 0;
  for (const g of summary.craftedMinions) { const t = Number(g.split('_').pop()); minion += X.minionTierXp[t] || 0; }
  cats.push({ key: 'minions', title: $t`Unique minion crafts`, earned: minion, max: X.CATEGORY_MAX.minions });

  const petBest = new Map();
  for (const p of summary.pets) petBest.set(p.type, Math.max(petBest.get(p.type) || 0, PET_RARITY[p.tier] || 0));
  const petScore = [...petBest.values()].reduce((a, b) => a + b, 0);
  cats.push({ key: 'petScore', title: $t`Pet score (approx.)`, earned: petScore * X.petScoreXp, max: X.CATEGORY_MAX.petScore });

  for (const c of cats) c.max = Math.max(c.max, c.earned);
  const tracked = cats.reduce((a, c) => a + c.earned, 0);
  return { categories: cats, skills: skillRows, tracked, total: summary.sbXp, other: Math.max(0, summary.sbXp - tracked), petScore };
}
function sum(a, k) { return a.reduce((s, x) => s + (x[k] || 0), 0); }
