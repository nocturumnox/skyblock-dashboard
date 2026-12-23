// Progress history: one snapshot per player, profile and day, kept on this computer
// (~/.local/share/skyblock-dashboard/history/<uuid>_<profile>.json). Nothing is sent anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { MAX_SB_XP } from './data/sbxp.js';

const DIR = path.join(DATA_DIR, 'history');
const KEEP_DAYS = 400;
const fileFor = (uuid, profileId) => path.join(DIR, `${String(uuid).replace(/[^a-z0-9]/gi, '')}_${String(profileId).replace(/[^a-z0-9-]/gi, '')}.json`);
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The numbers worth tracking, taken from one analysis result. */
export function snapshotOf(out, date = localDate()) {
  const s = out.summary;
  const skills = (out.breakdown?.skills || []).filter((x) => x.level != null);
  return {
    date, sbXp: s.sbXp, coins: (s.purse || 0) + (s.bank || 0), mp: s.magicalPower || 0,
    skillAvg: skills.length ? Math.round((skills.reduce((a, x) => a + x.level, 0) / skills.length) * 100) / 100 : null,
    petScore: out.pets?.score ?? null, bestiaryTiers: out.bestiary?.tiers ?? null, hotmTier: out.hotm?.tier ?? null,
    gardenLevel: out.garden?.available ? out.garden.level : null, catacombs: out.dungeons?.catacombs?.level ?? null,
    hotfTier: out.trees?.[1]?.tier ?? null, perkLevels: out.trees ? out.trees.reduce((a, t) => a + t.levels, 0) : null, shardLevels: out.shards?.known ? out.shards.levels : null,
    skills: Object.fromEntries((out.skillplan?.skills || []).filter((x) => x.known && x.level != null).map((x) => [x.id, x.level])), // single levels, for the weekly recap
  };
}

export function loadHistory(uuid, profileId) {
  try { return JSON.parse(fs.readFileSync(fileFor(uuid, profileId), 'utf8')); } catch { return []; }
}

/** Store today's snapshot (replacing an earlier one from today) and return the whole history, oldest first. */
export function saveSnapshot(uuid, profileId, snap) {
  const list = loadHistory(uuid, profileId).filter((x) => x.date !== snap.date);
  list.push(snap);
  list.sort((a, b) => a.date.localeCompare(b.date));
  const kept = list.slice(-KEEP_DAYS);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileFor(uuid, profileId), JSON.stringify(kept));
  return kept;
}

/** Pace over the last 30 days and where it leads in the next 30, up to the maximum level. */
export function historyReport(snaps, { days: ahead = 30 } = {}) {
  const last = snaps[snaps.length - 1];
  if (!last) return { snapshots: [], pace: null };
  const day = (d) => new Date(d + 'T12:00:00').getTime() / 86_400_000;
  const window = snaps.filter((x) => day(last.date) - day(x.date) <= 30);
  const first = window[0];
  const days = day(last.date) - day(first.date);
  const pace = days >= 1 ? (last.sbXp - first.sbXp) / days : null;
  const maxXp = Math.max(MAX_SB_XP, last.sbXp); const left = maxXp - last.sbXp;
  return {
    snapshots: snaps, dir: DIR, pace, gained: last.sbXp - first.sbXp, spanDays: days,
    maxXp, maxLevel: Math.floor(maxXp / 100), left, daysToMax: pace > 0 ? Math.ceil(left / pace) : null, days: ahead,
    projected: pace != null ? Math.min(maxXp, Math.round(last.sbXp + pace * ahead)) : null,
  };
}
